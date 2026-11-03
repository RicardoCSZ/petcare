/**
 * Pagamentos do PetCare via Pagar.me (API v5), com divisão automática (split):
 * o prestador recebe a parte dele direto no recebedor dele; o app fica com a comissão.
 *
 * - cadastrarRecebedor (callable): prestador informa a conta bancária → recebedor no Pagar.me.
 * - pagarComPix (callable): tutor paga um pedido aceito → pedido Pix com split; QR Code salvo em pagamentos/{pedidoId}.
 * - webhookPagarme (HTTP): Pagar.me avisa pago / estornado / falhou → confere o pedido na API e atualiza.
 * - aoMudarPedido (gatilho): pedido pago ou com Pix pendente foi cancelado → estorna / cancela a cobrança.
 *
 * Desligado até config/pagamentos.ativo = true (console do Firebase). Segredos:
 *   firebase functions:secrets:set PAGARME_SECRET_KEY      (sk_test_… no teste, sk_… em produção)
 *   firebase functions:secrets:set PAGARME_WEBHOOK_TOKEN   (texto aleatório; vai na URL do webhook)
 * Parâmetro: PAGARME_RECEBEDOR_APP = id do recebedor da plataforma (rp_…), pedido no deploy.
 */
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { defineSecret, defineString } from 'firebase-functions/params';

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: 'southamerica-east1', maxInstances: 5 });

const PAGARME_SECRET_KEY = defineSecret('PAGARME_SECRET_KEY');
const PAGARME_WEBHOOK_TOKEN = defineSecret('PAGARME_WEBHOOK_TOKEN');
const PAGARME_RECEBEDOR_APP = defineString('PAGARME_RECEBEDOR_APP');

/** Espelho de TAXA_APP em src/lib/format.ts. */
const TAXA_APP = 0.15;
/** Validade do QR Code Pix. */
const PIX_SEGUNDOS = 30 * 60;

const dividirValor = (centavos: number) => {
  const app = Math.round(centavos * TAXA_APP);
  return { prestador: centavos - app, app };
};

// ---------- Pagar.me ----------

async function pagarme<T = any>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  const res = await fetch(`https://api.pagar.me/core/v5${caminho}`, {
    method: metodo,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${PAGARME_SECRET_KEY.value()}:`).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.error('pagarme', { caminho, metodo, status: res.status, erro: json?.message, erros: json?.errors });
    throw new HttpsError('failed-precondition', json?.message ?? 'Falha no provedor de pagamento.');
  }
  return json as T;
}

async function pagamentosAtivos() {
  return (await db.doc('config/pagamentos').get()).data()?.ativo === true;
}

const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');

function cpfValido(cpf: string) {
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

// ---------- Avisos (central + push), do servidor ----------

async function avisar(paraUid: string, titulo: string, corpo: string, url: string, pedidoId: string) {
  try {
    await db.collection('notificacoes').add({
      paraUid,
      deUid: 'petcare',
      tipo: 'pagamento',
      titulo,
      corpo,
      url,
      lida: false,
      criadoEm: FieldValue.serverTimestamp(),
      pedidoId,
    });
    const tokens: string[] = (await db.doc(`pushTokens/${paraUid}`).get()).data()?.tokens ?? [];
    if (tokens.length) {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(tokens.map((to) => ({ to, title: titulo, body: corpo, sound: 'default', channelId: 'default', data: { url } }))),
      });
    }
  } catch (e) {
    logger.warn('aviso não enviado', e);
  }
}

// ---------- Recebedor do prestador ----------

interface DadosRecebedor {
  banco: string;
  agencia: string;
  agenciaDv?: string;
  conta: string;
  contaDv: string;
  tipoConta: 'checking' | 'savings';
  /** DD/MM/AAAA */
  nascimento: string;
  /** Centavos. */
  rendaMensal: number;
}

export const cadastrarRecebedor = onCall({ secrets: [PAGARME_SECRET_KEY] }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  if (!(await pagamentosAtivos())) throw new HttpsError('failed-precondition', 'Pagamentos ainda não estão ativos.');
  const perfil = (await db.doc(`users/${uid}`).get()).data();
  if (perfil?.papel !== 'prestador') throw new HttpsError('permission-denied', 'Só prestadores recebem pagamentos.');

  const d = req.data as DadosRecebedor;
  const banco = soDigitos(d.banco);
  const agencia = soDigitos(d.agencia);
  const conta = soDigitos(d.conta);
  if (banco.length !== 3 || !agencia || agencia.length > 5 || !conta || conta.length > 13 || !soDigitos(d.contaDv)) {
    throw new HttpsError('invalid-argument', 'Confira banco, agência e conta.');
  }
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(d.nascimento ?? '')) throw new HttpsError('invalid-argument', 'Data de nascimento inválida.');
  if (d.tipoConta !== 'checking' && d.tipoConta !== 'savings') throw new HttpsError('invalid-argument', 'Tipo de conta inválido.');

  // CPF vem do documento de identidade enviado na verificação (o mesmo nome do perfil).
  const cpf = soDigitos((await db.doc(`verificacaoDocs/${uid}_identidade`).get()).data()?.cpf);
  if (!cpfValido(cpf)) throw new HttpsError('failed-precondition', 'Envie o documento de identidade com CPF em Verificação antes.');
  const email = req.auth?.token.email;
  if (!email) throw new HttpsError('failed-precondition', 'Sua conta precisa de e-mail.');

  const contaBancaria = {
    holder_name: perfil.nome,
    holder_type: 'individual',
    holder_document: cpf,
    bank: banco,
    branch_number: agencia,
    ...(soDigitos(d.agenciaDv) && { branch_check_digit: soDigitos(d.agenciaDv) }),
    account_number: conta,
    account_check_digit: soDigitos(d.contaDv),
    type: d.tipoConta,
  };

  const ref = db.doc(`recebedores/${uid}`);
  const atual = (await ref.get()).data();
  let recipientId: string = atual?.recipientId;
  if (recipientId) {
    await pagarme(`/recipients/${recipientId}/default-bank-account`, 'PATCH', { bank_account: contaBancaria });
  } else {
    const r = await pagarme<{ id: string; status: string }>('/recipients', 'POST', {
      code: uid,
      register_information: {
        name: perfil.nome,
        email,
        document: cpf,
        type: 'individual',
        birthdate: d.nascimento,
        monthly_income: Math.max(0, Math.round(Number(d.rendaMensal) || 0)),
        professional_occupation: 'Prestador de serviços para pets',
      },
      default_bank_account: contaBancaria,
      transfer_settings: { transfer_enabled: true, transfer_interval: 'Weekly', transfer_day: 5 },
    });
    recipientId = r.id;
  }
  await ref.set(
    {
      recipientId,
      banco,
      contaFinal: conta.slice(-4),
      tipoConta: d.tipoConta,
      atualizadoEm: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await db.doc(`users/${uid}`).update({ recebimentoOk: true });
  return { ok: true };
});

// ---------- Cobrança Pix ----------

export const pagarComPix = onCall({ secrets: [PAGARME_SECRET_KEY] }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  if (!(await pagamentosAtivos())) throw new HttpsError('failed-precondition', 'Pagamentos ainda não estão ativos.');
  const { pedidoId, cpf: cpfInformado } = req.data as { pedidoId: string; cpf?: string };

  const pedidoRef = db.doc(`pedidos/${pedidoId}`);
  const pedido = (await pedidoRef.get()).data();
  if (!pedido || pedido.tutorId !== uid) throw new HttpsError('not-found', 'Pedido não encontrado.');
  if (pedido.status !== 'aceito') throw new HttpsError('failed-precondition', 'O pagamento é feito depois que o prestador aceita.');

  const pagRef = db.doc(`pagamentos/${pedidoId}`);
  const atual = (await pagRef.get()).data();
  if (atual?.status === 'pago') throw new HttpsError('already-exists', 'Este pedido já está pago.');
  // Pix ainda válido: devolve o mesmo (não cria cobrança duplicada).
  if (atual?.status === 'pendente' && atual.expiraEm?.toMillis() > Date.now() + 60_000) return { ok: true };

  const recebedor = (await db.doc(`recebedores/${pedido.prestadorId}`).get()).data();
  if (!recebedor?.recipientId) throw new HttpsError('failed-precondition', 'Este prestador ainda não cadastrou a conta para receber.');

  // CPF do pagador: informado agora (guardado só para o servidor) ou o da última vez.
  const pagadorRef = db.doc(`pagadores/${uid}`);
  const cpf = cpfInformado ? soDigitos(cpfInformado) : soDigitos((await pagadorRef.get()).data()?.cpf);
  if (!cpfValido(cpf)) throw new HttpsError('invalid-argument', 'Informe um CPF válido.');
  if (cpfInformado) await pagadorRef.set({ cpf }, { merge: true });

  const telefone = soDigitos((await db.doc(`contacts/${uid}`).get()).data()?.telefone);
  if (telefone.length < 10) throw new HttpsError('failed-precondition', 'Cadastre seu telefone em Meus dados.');
  const email = req.auth?.token.email;
  if (!email) throw new HttpsError('failed-precondition', 'Sua conta precisa de e-mail.');

  const valor: number = pedido.valor;
  const { prestador, app } = dividirValor(valor);
  const ordem = await pagarme<any>('/orders', 'POST', {
    code: pedidoId,
    metadata: { pedidoId },
    customer: {
      name: pedido.tutorNome,
      email,
      type: 'individual',
      document: cpf,
      document_type: 'CPF',
      phones: { mobile_phone: { country_code: '55', area_code: telefone.slice(0, 2), number: telefone.slice(2) } },
    },
    items: [{ code: pedidoId, description: `PetCare · ${pedido.tipo} com ${pedido.pet?.nome ?? 'pet'}`.slice(0, 250), amount: valor, quantity: 1 }],
    payments: [
      {
        payment_method: 'pix',
        pix: { expires_in: PIX_SEGUNDOS },
        split: [
          {
            amount: prestador,
            type: 'flat',
            recipient_id: recebedor.recipientId,
            options: { liable: false, charge_processing_fee: false, charge_remainder_fee: false },
          },
          {
            // A plataforma paga a tarifa do Pix e responde por contestações.
            amount: app,
            type: 'flat',
            recipient_id: PAGARME_RECEBEDOR_APP.value(),
            options: { liable: true, charge_processing_fee: true, charge_remainder_fee: true },
          },
        ],
      },
    ],
  });

  const cobranca = ordem.charges?.[0];
  const tx = cobranca?.last_transaction;
  if (!cobranca || !tx?.qr_code) throw new HttpsError('internal', 'Não foi possível gerar o Pix.');
  await pagRef.set({
    pedidoId,
    tutorId: pedido.tutorId,
    prestadorId: pedido.prestadorId,
    valor,
    valorPrestador: prestador,
    valorApp: app,
    metodo: 'pix',
    status: 'pendente',
    orderId: ordem.id,
    chargeId: cobranca.id,
    pixCodigo: tx.qr_code,
    pixImagem: tx.qr_code_url ?? null,
    expiraEm: Timestamp.fromDate(new Date(tx.expires_at ?? Date.now() + PIX_SEGUNDOS * 1000)),
    criadoEm: FieldValue.serverTimestamp(),
  });
  await pedidoRef.update({ pagamento: 'pendente' });
  return { ok: true };
});

// ---------- Webhook ----------

/** Status do pedido no Pagar.me → status do pagamento no app. */
function statusDoPagamento(ordem: any): 'pago' | 'estornado' | 'falhou' | 'cancelado' | null {
  const cobranca = ordem.charges?.[0];
  if (cobranca?.status === 'refunded') return 'estornado';
  if (ordem.status === 'paid' || cobranca?.status === 'paid') return 'pago';
  if (ordem.status === 'canceled' || cobranca?.status === 'canceled') return 'cancelado';
  if (ordem.status === 'failed' || cobranca?.status === 'failed') return 'falhou';
  return null;
}

export const webhookPagarme = onRequest({ secrets: [PAGARME_SECRET_KEY, PAGARME_WEBHOOK_TOKEN] }, async (req, res) => {
  if (req.method !== 'POST' || req.query.token !== PAGARME_WEBHOOK_TOKEN.value()) {
    res.status(401).send('não autorizado');
    return;
  }
  const evento = req.body ?? {};
  const dados = evento.data ?? {};
  const orderId: string | undefined = String(evento.type ?? '').startsWith('order.') ? dados.id : dados.order?.id;
  if (!orderId) {
    res.status(200).send('ignorado');
    return;
  }
  try {
    // Nunca confia no corpo: consulta o pedido direto no Pagar.me.
    const ordem = await pagarme<any>(`/orders/${orderId}`);
    const pedidoId: string | undefined = ordem.metadata?.pedidoId ?? ordem.code;
    const novo = statusDoPagamento(ordem);
    if (!pedidoId || !novo) {
      res.status(200).send('sem mudança');
      return;
    }
    const pagRef = db.doc(`pagamentos/${pedidoId}`);
    const pag = (await pagRef.get()).data();
    if (!pag || pag.orderId !== orderId || pag.status === novo) {
      res.status(200).send('sem mudança');
      return;
    }
    await pagRef.update({ status: novo, [`tempos.${novo}`]: FieldValue.serverTimestamp() });
    await db.doc(`pedidos/${pedidoId}`).update({ pagamento: novo });
    const valor = (pag.valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const url = `/pedido/${pedidoId}`;
    if (novo === 'pago') {
      await avisar(pag.tutorId, 'Pagamento confirmado ✅', `Recebemos ${valor} pelo Pix.`, url, pedidoId);
      await avisar(pag.prestadorId, 'Pedido pago 💰', `O tutor pagou ${valor}. Você pode iniciar o serviço.`, url, pedidoId);
    } else if (novo === 'estornado') {
      await avisar(pag.tutorId, 'Pagamento devolvido', `${valor} foram estornados para você.`, url, pedidoId);
    }
    res.status(200).send('ok');
  } catch (e) {
    logger.error('webhook', e);
    res.status(500).send('erro');
  }
});

// ---------- Cancelou depois de pagar (ou com Pix pendente) ----------

export const aoMudarPedido = onDocumentUpdated({ document: 'pedidos/{pedidoId}', secrets: [PAGARME_SECRET_KEY] }, async (ev) => {
  const antes = ev.data?.before.data();
  const depois = ev.data?.after.data();
  if (!antes || !depois || antes.status === depois.status) return;
  if (!['cancelado', 'recusado', 'expirado'].includes(depois.status)) return;
  if (!['pago', 'pendente'].includes(depois.pagamento)) return;

  const pagRef = db.doc(`pagamentos/${ev.params.pedidoId}`);
  const pag = (await pagRef.get()).data();
  if (!pag?.chargeId) return;
  // Pago: estorno total (a confirmação chega pelo webhook charge.refunded). Pendente: cancela o Pix.
  await pagarme(`/charges/${pag.chargeId}`, 'DELETE');
  const status = pag.status === 'pago' ? 'estornando' : 'cancelado';
  await pagRef.update({ status, [`tempos.${status}`]: FieldValue.serverTimestamp() });
  await ev.data!.after.ref.update({ pagamento: status });
});
