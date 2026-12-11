import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';

import { calcularValores } from './comissao';
import { avisar } from './fechamento';

/**
 * Pagamento pelo app: Pix no Pagar.me (API v5) com divisão automática.
 * O tutor paga preço + taxa; o recebedor do prestador recebe preço − comissão; o resto fica com a
 * plataforma, que paga a tarifa do Pix. Tudo aqui roda com o Admin SDK (fora das regras); o app só lê
 * pagamentos/{pedidoId}, recebedores/{uid} e pagadores/{uid} (firestore.rules).
 * Desligado enquanto config/pagamentos.ativo != true.
 */
const PAGARME_SECRET_KEY = defineSecret('PAGARME_SECRET_KEY');
const PAGARME_WEBHOOK_TOKEN = defineSecret('PAGARME_WEBHOOK_TOKEN');
/** Recebedor da plataforma no Pagar.me (rp_...). */
const PAGARME_RECEBEDOR_APP = defineString('PAGARME_RECEBEDOR_APP');

const API = 'https://api.pagar.me/core/v5';
const PIX_EXPIRA_S = 60 * 60; // 1 h
const DESFEITOS = ['cancelado', 'recusado', 'expirado'];
const db = () => getFirestore();

async function pagarme<T = any>(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: {
      Authorization: `Basic ${Buffer.from(`${PAGARME_SECRET_KEY.value()}:`).toString('base64')}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  const json = texto ? JSON.parse(texto) : {};
  if (!r.ok) {
    logger.error('pagar.me recusou', { caminho, status: r.status, resposta: json });
    throw new Error(`pagarme ${r.status}`);
  }
  return json as T;
}

async function pagamentosLigados() {
  return (await db().doc('config/pagamentos').get()).get('ativo') === true;
}

/** "(44) 99999-8888" → { ddd: '44', numero: '999998888' } */
function telefone(t: unknown) {
  const d = String(t ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return d.length >= 10 ? { ddd: d.slice(0, 2), numero: d.slice(2) } : null;
}

const cpfOk = (c: string) => {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
};

// ---------- Tutor: gerar o Pix do pedido ----------

export const criarPix = onCall({ secrets: [PAGARME_SECRET_KEY], region: 'southamerica-east1' }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  const { pedidoId, cpf } = (req.data ?? {}) as { pedidoId?: string; cpf?: string };
  if (typeof pedidoId !== 'string' || !pedidoId) throw new HttpsError('invalid-argument', 'Pedido inválido.');
  const doc = String(cpf ?? '').replace(/\D/g, '');
  if (!cpfOk(doc)) throw new HttpsError('invalid-argument', 'CPF inválido.');
  if (!(await pagamentosLigados())) throw new HttpsError('failed-precondition', 'O pagamento pelo app não está ligado.');

  const pedidoRef = db().doc(`pedidos/${pedidoId}`);
  const pagRef = db().doc(`pagamentos/${pedidoId}`);
  const [pedidoSnap, pagSnap] = await Promise.all([pedidoRef.get(), pagRef.get()]);
  const p = pedidoSnap.data();
  if (!p || p.tutorId !== uid) throw new HttpsError('permission-denied', 'Só o tutor do pedido paga.');
  if (p.status !== 'aceito') throw new HttpsError('failed-precondition', 'O pagamento é feito depois do aceite e antes do serviço.');
  if (p.pagamento === 'pago') throw new HttpsError('already-exists', 'Este pedido já está pago.');

  // Pix vigente: devolve o mesmo (não cria cobrança duplicada).
  const atual = pagSnap.data();
  if (atual?.status === 'pendente' && atual.expiraEm && (atual.expiraEm as Timestamp).toMillis() > Date.now() + 60_000) return { ok: true };

  const recebedor = (await db().doc(`recebedores/${p.prestadorId}`).get()).data();
  if (!recebedor?.recipientId) throw new HttpsError('failed-precondition', 'O prestador ainda não cadastrou a conta para receber.');

  const [tutorSnap, contatoSnap, authUser] = await Promise.all([
    db().doc(`users/${uid}`).get(),
    db().doc(`contacts/${uid}`).get(),
    getAuth().getUser(uid),
  ]);
  const fone = telefone(contatoSnap.get('telefone'));
  if (!fone) throw new HttpsError('failed-precondition', 'Cadastre seu telefone em Meus dados para pagar.');
  const email = authUser.email ?? req.auth?.token.email;
  if (!email) throw new HttpsError('failed-precondition', 'Sua conta precisa de um e-mail para pagar.');

  const v = calcularValores(p.valor);
  const ordem = await pagarme('POST', '/orders', {
    code: pedidoId,
    closed: true,
    customer: {
      name: String(tutorSnap.get('nome') ?? p.tutorNome).slice(0, 64),
      email,
      document: doc,
      document_type: 'CPF',
      type: 'individual',
      phones: { mobile_phone: { country_code: '55', area_code: fone.ddd, number: fone.numero } },
    },
    items: [{ code: pedidoId, amount: v.totalTutor, quantity: 1, description: `Petrilha · ${p.tipo} · ${p.pet?.nome ?? 'pet'}`.slice(0, 256) }],
    payments: [
      {
        payment_method: 'pix',
        amount: v.totalTutor,
        pix: { expires_in: PIX_EXPIRA_S },
        split: [
          {
            amount: v.repasse,
            recipient_id: recebedor.recipientId,
            type: 'flat',
            options: { charge_processing_fee: false, charge_remainder_fee: false, liable: true },
          },
          {
            amount: v.totalTutor - v.repasse,
            recipient_id: PAGARME_RECEBEDOR_APP.value(),
            type: 'flat',
            options: { charge_processing_fee: true, charge_remainder_fee: true, liable: true },
          },
        ],
      },
    ],
    metadata: { pedidoId, tutorId: uid, prestadorId: p.prestadorId },
  });

  const charge = ordem.charges?.[0];
  const tx = charge?.last_transaction ?? {};
  if (!charge?.id || !tx.qr_code) {
    logger.error('pix sem qr code', { pedidoId, ordem: ordem.id, status: charge?.status });
    throw new HttpsError('unavailable', 'Não foi possível gerar o Pix agora. Tente novamente.');
  }

  const batch = db().batch();
  batch.set(pagRef, {
    tutorId: uid,
    prestadorId: p.prestadorId,
    status: 'pendente',
    ...v,
    orderId: ordem.id,
    chargeId: charge.id,
    pixCopiaECola: tx.qr_code,
    pixQrUrl: tx.qr_code_url ?? null,
    expiraEm: tx.expires_at ? Timestamp.fromDate(new Date(tx.expires_at)) : Timestamp.fromMillis(Date.now() + PIX_EXPIRA_S * 1000),
    criadoEm: FieldValue.serverTimestamp(),
  });
  batch.update(pedidoRef, { pagamento: 'pendente' });
  batch.set(db().doc(`pagadores/${uid}`), { cpf: doc, atualizadoEm: FieldValue.serverTimestamp() });
  await batch.commit();
  return { ok: true };
});

// ---------- Prestador: conta para receber ----------

interface DadosRecebedor {
  nascimento: string;
  nomeMae: string;
  profissao: string;
  rendaMensal: number;
  uf: string;
  bairro: string;
  cidade: string;
  banco: string;
  agencia: string;
  agenciaDigito: string;
  conta: string;
  contaDigito: string;
  tipoConta: 'checking' | 'savings';
}

export const salvarRecebedor = onCall({ secrets: [PAGARME_SECRET_KEY], region: 'southamerica-east1' }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  const d = (req.data ?? {}) as DadosRecebedor;
  const str = (x: unknown, min: number, max: number) => typeof x === 'string' && x.trim().length >= min && x.trim().length <= max;
  if (
    !/^\d{2}\/\d{2}\/\d{4}$/.test(d.nascimento ?? '') ||
    !str(d.nomeMae, 5, 80) ||
    !str(d.profissao, 3, 60) ||
    !(Number.isFinite(d.rendaMensal) && d.rendaMensal > 0) ||
    !/^[A-Z]{2}$/.test(d.uf ?? '') ||
    !str(d.bairro, 2, 60) ||
    !str(d.cidade, 2, 60) ||
    !/^\d{3}$/.test(d.banco ?? '') ||
    !/^\d{3,5}$/.test(d.agencia ?? '') ||
    !/^\d?$/.test(d.agenciaDigito ?? '') ||
    !/^\d{3,13}$/.test(d.conta ?? '') ||
    !/^\d{1,2}$/.test(d.contaDigito ?? '') ||
    !['checking', 'savings'].includes(d.tipoConta)
  ) {
    throw new HttpsError('invalid-argument', 'Confira os dados informados.');
  }

  const [userSnap, contatoSnap, idSnap, recSnap, authUser] = await Promise.all([
    db().doc(`users/${uid}`).get(),
    db().doc(`contacts/${uid}`).get(),
    db().doc(`verificacaoDocs/${uid}_identidade`).get(),
    db().doc(`recebedores/${uid}`).get(),
    getAuth().getUser(uid),
  ]);
  const perfil = userSnap.data();
  if (perfil?.papel !== 'prestador') throw new HttpsError('permission-denied', 'Só prestadores cadastram conta para receber.');
  const cpf = String(idSnap.get('cpf') ?? '');
  if (!cpfOk(cpf)) throw new HttpsError('failed-precondition', 'Envie o documento com foto (com o CPF) na Verificação antes.');
  const c = contatoSnap.data() ?? {};
  const fone = telefone(c.telefone);
  const cep = String(c.cep ?? '').replace(/\D/g, '');
  if (!fone || cep.length !== 8 || !c.rua || !c.numero) throw new HttpsError('failed-precondition', 'Complete telefone e endereço em Meus dados.');
  if (!authUser.email) throw new HttpsError('failed-precondition', 'Sua conta precisa de um e-mail.');

  const nome = String(perfil.nome).slice(0, 128);
  const conta = {
    holder_name: nome.slice(0, 30),
    holder_type: 'individual',
    holder_document: cpf,
    bank: d.banco,
    branch_number: d.agencia,
    ...(d.agenciaDigito ? { branch_check_digit: d.agenciaDigito } : {}),
    account_number: d.conta,
    account_check_digit: d.contaDigito,
    type: d.tipoConta,
  };

  let recipientId: string | undefined = recSnap.get('recipientId');
  let status: string | undefined;
  if (recipientId) {
    // Já tem recebedor: troca só a conta bancária.
    const r = await pagarme('PATCH', `/recipients/${recipientId}/default-bank-account`, { bank_account: conta });
    status = r.status;
  } else {
    const r = await pagarme('POST', '/recipients', {
      code: uid,
      register_information: {
        name: nome,
        email: authUser.email,
        document: cpf,
        type: 'individual',
        mother_name: d.nomeMae.trim(),
        birthdate: d.nascimento,
        monthly_income: Math.round(d.rendaMensal),
        professional_occupation: d.profissao.trim(),
        phone_numbers: [{ ddd: fone.ddd, number: fone.numero, type: 'mobile' }],
        address: {
          street: String(c.rua).slice(0, 64),
          complementary: String(c.complemento || 'Sem complemento').slice(0, 64),
          street_number: String(c.numero).slice(0, 10),
          neighborhood: d.bairro.trim(),
          city: d.cidade.trim(),
          state: d.uf,
          zip_code: cep,
          reference_point: 'Não informado',
        },
      },
      default_bank_account: conta,
      transfer_settings: { transfer_enabled: true, transfer_interval: 'Daily', transfer_day: 0 },
      automatic_anticipation_settings: { enabled: false },
    });
    recipientId = r.id;
    status = r.status;
  }

  const batch = db().batch();
  batch.set(
    db().doc(`recebedores/${uid}`),
    { recipientId, banco: d.banco, finalConta: d.conta.slice(-4), status: status ?? null, atualizadoEm: FieldValue.serverTimestamp() },
    { merge: true },
  );
  batch.update(db().doc(`users/${uid}`), { recebimentoOk: true });
  await batch.commit();
  return { ok: true };
});

// ---------- Webhook do Pagar.me ----------

/**
 * URL: https://southamerica-east1-<projeto>.cloudfunctions.net/webhookPagarme?token=<PAGARME_WEBHOOK_TOKEN>
 * Eventos: order.paid, order.payment_failed, order.canceled, charge.paid, charge.refunded, charge.payment_failed.
 */
export const webhookPagarme = onRequest({ secrets: [PAGARME_WEBHOOK_TOKEN], region: 'southamerica-east1' }, async (req, res) => {
  if (req.method !== 'POST' || req.query.token !== PAGARME_WEBHOOK_TOKEN.value()) {
    res.status(401).send('não autorizado');
    return;
  }
  const tipo: string = req.body?.type ?? '';
  const dados = req.body?.data ?? {};
  const orderId: string | undefined = tipo.startsWith('order.') ? dados.id : dados.order?.id;
  if (!orderId) {
    res.status(200).send('ignorado');
    return;
  }
  const achados = await db().collection('pagamentos').where('orderId', '==', orderId).limit(1).get();
  if (achados.empty) {
    logger.warn('webhook sem pagamento', { tipo, orderId });
    res.status(200).send('desconhecido');
    return;
  }
  const pagRef = achados.docs[0].ref;
  const pedidoId = pagRef.id;
  const pedidoRef = db().doc(`pedidos/${pedidoId}`);

  let novo: string | null = null;
  if (tipo === 'order.paid' || tipo === 'charge.paid') novo = 'pago';
  else if (tipo === 'order.payment_failed' || tipo === 'charge.payment_failed') novo = 'falhou';
  else if (tipo === 'charge.refunded' || tipo === 'order.canceled') novo = 'estornado';
  if (!novo) {
    res.status(200).send('ignorado');
    return;
  }

  // Idempotente: o Pagar.me reenvia eventos; só age na primeira vez.
  const mudou = await db().runTransaction(async (tx) => {
    const atual = (await tx.get(pagRef)).data();
    if (!atual || atual.status === novo || (atual.status === 'pago' && novo === 'falhou')) return null;
    tx.update(pagRef, { status: novo, ...(novo === 'pago' ? { pagoEm: FieldValue.serverTimestamp() } : {}), atualizadoEm: FieldValue.serverTimestamp() });
    if (novo === 'pago' || novo === 'estornado') tx.update(pedidoRef, { pagamento: novo });
    return atual;
  });

  if (mudou && novo === 'pago') {
    const pet = (await pedidoRef.get()).get('pet.nome') ?? 'o pet';
    await Promise.all([
      avisar(mudou.prestadorId, pedidoId, 'Pagamento confirmado 💰', `O tutor pagou o serviço com ${pet}. Já pode sair no horário combinado.`),
      avisar(mudou.tutorId, pedidoId, 'Pagamento confirmado ✅', `Recebemos seu Pix do serviço com ${pet}.`),
    ]);
  } else if (mudou && novo === 'estornado') {
    await avisar(mudou.tutorId, pedidoId, 'Valor devolvido', 'O valor do Pix foi devolvido para a sua conta.');
  }
  res.status(200).send('ok');
});

// ---------- Estorno automático ----------

/** Pedido pago que terminou sem o serviço (cancelado, recusado, expirado): devolve o Pix ao tutor. */
export const estornarPedidoDesfeito = onDocumentUpdated(
  { document: 'pedidos/{id}', secrets: [PAGARME_SECRET_KEY], region: 'southamerica-east1' },
  async (event) => {
    const antes = event.data?.before.data();
    const depois = event.data?.after.data();
    if (!antes || !depois || DESFEITOS.includes(antes.status) || !DESFEITOS.includes(depois.status) || depois.pagamento !== 'pago') return;
    const pagRef = db().doc(`pagamentos/${event.params.id}`);
    const pag = (await pagRef.get()).data();
    if (!pag?.chargeId || pag.status !== 'pago') return;
    try {
      await pagarme('DELETE', `/charges/${pag.chargeId}`);
      await pagRef.update({ status: 'estornando', atualizadoEm: FieldValue.serverTimestamp() });
    } catch (e) {
      logger.error('estorno falhou: devolver manualmente no painel do Pagar.me', { pedidoId: event.params.id, erro: String(e) });
      await pagRef.update({ estornoErro: true, atualizadoEm: FieldValue.serverTimestamp() });
    }
  },
);
