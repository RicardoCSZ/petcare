import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { calcularValores } from './comissao';
import { db, functions } from './firebase';
import { notificar } from './notificacoes';
import { pixCopiaECola, txidDoPedido, type TipoChave } from './pix';
import type { Pedido } from './types';

/**
 * Pagamento pelo app, ligado em config/pagamentos.ativo. Dois modos:
 * - 'manual' (padrão): o tutor paga um Pix para a chave do Petrilha (código gerado no app, src/lib/pix.ts),
 *   avisa "já paguei" e o admin confere no extrato e confirma; o repasse ao prestador e a devolução
 *   em cancelamento também são feitos pelo admin, que marca aqui. Sem servidor.
 * - 'pagarme': Pix com divisão automática pelo servidor (functions/src/pagamentos.ts).
 */

export type ModoPagamento = 'manual' | 'pagarme';

/** config/pagamentos — qualquer pessoa logada lê. A chave é a do Petrilha (recebe os Pix no modo manual). */
export interface ConfigPagamentos {
  ativo: boolean;
  modo: ModoPagamento;
  chavePix?: string;
  nomeRecebedor?: string;
  cidadeRecebedor?: string;
  /** UIDs dos admins que recebem push quando um tutor avisa um Pix. */
  avisarAdmins?: string[];
  /** Promoção: primeiro pedido do tutor sem a taxa de serviço. */
  primeiroSemTaxa?: boolean;
  /** Pedidos criados antes deste momento seguem como antes (pago direto ao prestador). */
  inicio?: Timestamp;
}

export function watchConfigPagamentos(cb: (c: ConfigPagamentos) => void) {
  return onSnapshot(
    doc(db, 'config', 'pagamentos'),
    (snap) => {
      const d = snap.data() ?? {};
      cb({
        ativo: d.ativo === true,
        modo: d.modo === 'pagarme' ? 'pagarme' : 'manual',
        chavePix: d.chavePix,
        nomeRecebedor: d.nomeRecebedor,
        cidadeRecebedor: d.cidadeRecebedor,
        avisarAdmins: Array.isArray(d.avisarAdmins) ? d.avisarAdmins.filter((x: unknown) => typeof x === 'string') : [],
        primeiroSemTaxa: d.primeiroSemTaxa === true,
        inicio: d.inicio?.toMillis ? (d.inicio as Timestamp) : undefined,
      });
    },
    () => cb({ ativo: false, modo: 'manual' }),
  );
}

/** O pedido passa pelo pagamento do app? (mesmo teste de cobrancaExigida em firestore.rules) */
export function pagamentoExigido(cfg: ConfigPagamentos | null | undefined, p: Pick<Pedido, 'tempos' | 'valor'> | null | undefined) {
  if (!cfg?.ativo || !p || !(p.valor > 0)) return false;
  // Pedidos não têm criadoEm: o momento do pedido é tempos.aguardando.
  const criado = p.tempos?.aguardando?.toMillis?.();
  if (criado == null) return false;
  return !cfg.inicio || criado >= cfg.inicio.toMillis();
}

export type StatusPagamento = 'informado' | 'recusado' | 'pendente' | 'pago' | 'falhou' | 'estornando' | 'estornado' | 'expirado';

/** pagamentos/{pedidoId} — tutor e prestador do pedido leem. */
export interface Pagamento {
  id?: string;
  tutorId: string;
  prestadorId: string;
  tutorNome?: string;
  prestadorNome?: string;
  descricao?: string;
  modo?: ModoPagamento;
  txid?: string;
  motivo?: string;
  informadoEm?: Timestamp;
  confirmadoEm?: Timestamp;
  repassadoEm?: Timestamp;
  estornadoEm?: Timestamp;
  /** Pago com crédito de pacote de passeios (src/lib/pacotes.ts). */
  pacoteId?: string;
  /** Centavos de identificação somados ao Pix (ficam com o Petrilha). totalTutor já os inclui. */
  centavos?: number;
  gorjetaCentavos?: number;
  /** 'primeiro_pedido': sem taxa de serviço. */
  cupom?: string;
  /** Gorjeta (centavos), 100% para o prestador. */
  gorjeta?: number;
  gorjetaStatus?: 'informada' | 'confirmada' | 'recusada';
  gorjetaEm?: Timestamp;
  gorjetaRepassadaEm?: Timestamp;
  status: StatusPagamento;
  valor: number;
  taxaTutor: number;
  totalTutor: number;
  comissao: number;
  repasse: number;
  pixCopiaECola?: string;
  pixQrUrl?: string;
  expiraEm?: Timestamp;
  pagoEm?: Timestamp;
}

/** recebedores/{uid} — o prestador e admins leem. */
export interface Recebedor {
  /** Modo manual: Pix do prestador para o repasse. */
  tipoChave?: TipoChave;
  chavePix?: string;
  titular?: string;
  /** Modo Pagar.me (servidor). */
  recipientId?: string;
  banco?: string;
  finalConta?: string;
  status?: string;
  atualizadoEm?: Timestamp;
}

export function watchPagamentosAtivos(cb: (ativo: boolean) => void) {
  return onSnapshot(
    doc(db, 'config', 'pagamentos'),
    (snap) => cb(snap.data()?.ativo === true),
    () => cb(false),
  );
}

export function watchPagamento(pedidoId: string, cb: (p: Pagamento | null) => void) {
  return onSnapshot(
    doc(db, 'pagamentos', pedidoId),
    (snap) => cb(snap.exists() ? (snap.data() as Pagamento) : null),
    () => cb(null),
  );
}

export function watchRecebedor(uid: string, cb: (r: Recebedor | null) => void) {
  return onSnapshot(
    doc(db, 'recebedores', uid),
    (snap) => cb(snap.exists() ? (snap.data() as Recebedor) : null),
    () => cb(null),
  );
}

/** CPF salvo do último Pix (só o dono lê). */
export function watchPagador(uid: string, cb: (cpf: string | null) => void) {
  return onSnapshot(
    doc(db, 'pagadores', uid),
    (snap) => cb((snap.data()?.cpf as string | undefined) ?? null),
    () => cb(null),
  );
}

/** Gera (ou devolve o vigente) Pix do pedido. O servidor confere tutor, status e valores. */
export async function gerarPix(pedidoId: string, cpf: string) {
  const fn = httpsCallable<{ pedidoId: string; cpf: string }, { ok: true }>(functions, 'criarPix');
  await fn({ pedidoId, cpf: cpf.replace(/\D/g, '') });
}

export interface DadosRecebedor {
  nascimento: string; // dd/mm/aaaa
  nomeMae: string;
  profissao: string;
  rendaMensal: number; // reais
  uf: string;
  bairro: string;
  cidade: string;
  banco: string; // 3 dígitos
  agencia: string;
  agenciaDigito: string;
  conta: string;
  contaDigito: string;
  tipoConta: 'checking' | 'savings';
}

/** Cria/atualiza o recebedor no Pagar.me. Nome, CPF, telefone e endereço o servidor lê do cadastro. */
export async function salvarRecebedor(dados: DadosRecebedor) {
  const fn = httpsCallable<DadosRecebedor, { ok: true }>(functions, 'salvarRecebedor');
  await fn(dados);
}

export const STATUS_PAGAMENTO: Record<StatusPagamento, { rotulo: string; cor: string }> = {
  informado: { rotulo: 'Confirmando o Pix', cor: '#D97B2B' },
  recusado: { rotulo: 'Pix não encontrado', cor: '#EB5757' },
  pendente: { rotulo: 'Aguardando pagamento', cor: '#D97B2B' },
  pago: { rotulo: 'Pago', cor: '#27AE60' },
  falhou: { rotulo: 'Pagamento não aprovado', cor: '#EB5757' },
  estornando: { rotulo: 'Devolvendo o valor', cor: '#D97B2B' },
  estornado: { rotulo: 'Valor devolvido', cor: '#828282' },
  expirado: { rotulo: 'Pix expirado', cor: '#828282' },
};

/** Mensagem legível de um erro das Cloud Functions (HttpsError traz a mensagem do servidor). */
export function erroFuncao(e: unknown, padrao: string) {
  const msg = (e as { message?: string })?.message;
  return msg && !/internal/i.test(msg) ? msg : padrao;
}

// ---------- Pix manual ----------

/** Código Pix copia e cola para a chave do Petrilha. txid identifica no extrato (PC = pedido, PG = gorjeta). */
export function pixParaPetrilha(cfg: ConfigPagamentos, valorCentavos: number, txid: string) {
  if (!cfg.chavePix) return null;
  return pixCopiaECola({
    chave: cfg.chavePix,
    valorCentavos,
    nome: cfg.nomeRecebedor ?? 'Petrilha',
    cidade: cfg.cidadeRecebedor ?? 'Brasil',
    txid,
  });
}

export const txidGorjeta = (pedidoId: string) => `PG${pedidoId.replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 25);

/**
 * Centavos de identificação (1 a 99), somados ao valor do Pix para que cada cobrança tenha um valor
 * único e o admin ache o pagamento no extrato só pelo valor. Saem do id (estáveis: o mesmo QR em
 * qualquer aparelho) e ficam com o Petrilha. `tipo` separa pedido, gorjeta e pacote do mesmo id.
 */
export function centavosDe(id: string, tipo: 'pedido' | 'gorjeta' | 'pacote') {
  let h = 2166136261;
  for (const ch of `${tipo}:${id}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 99) + 1;
}

/** Primeiro pedido do tutor? (nenhum outro pago pelo app nem concluído). */
export const ehPrimeiroPedido = (pedido: Pedido, doTutor: Pedido[]) =>
  !doTutor.some((p) => p.id !== pedido.id && (p.pagamento === 'pago' || p.status === 'concluido'));

/** Avisa os admins configurados (push + central). As regras aceitam aviso de pagamento do tutor do pedido a um admin. */
function avisarAdmins(cfg: ConfigPagamentos, pedidoId: string, titulo: string, corpo: string) {
  for (const uid of cfg.avisarAdmins ?? []) {
    void notificar(uid, 'pagamento', { titulo, corpo, url: '/admin-pagamentos' }, { pedidoId });
  }
}

/** Comprovante (imagem) do Pix: comprovantesPix/{pedidoId}, só o tutor e os admins leem. */
export function enviarComprovante(pedidoId: string, tutorId: string, imagem: string) {
  return setDoc(doc(db, 'comprovantesPix', pedidoId), { tutorId, imagem, criadoEm: serverTimestamp() });
}

export async function getComprovante(pedidoId: string) {
  try {
    return ((await getDoc(doc(db, 'comprovantesPix', pedidoId))).data()?.imagem as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Tutor: "já paguei" (cria ou reabre o aviso). As regras conferem pedido aceito e valores. */
export async function informarPagamento(pedido: Pedido, atual: Pagamento | null, cfg: ConfigPagamentos, { semTaxa = false } = {}) {
  const ref = doc(db, 'pagamentos', pedido.id);
  if (atual?.status === 'recusado') {
    await updateDoc(ref, { status: 'informado', informadoEm: serverTimestamp(), motivo: '' });
  } else {
    const v = calcularValores(pedido.valor, { semTaxa });
    const centavos = centavosDe(pedido.id, 'pedido');
    await setDoc(ref, {
      tutorId: pedido.tutorId,
      prestadorId: pedido.prestadorId,
      tutorNome: pedido.tutorNome,
      prestadorNome: pedido.prestadorNome,
      descricao: `${pedido.tipo} · ${pedido.pet.nome}`.slice(0, 80),
      modo: 'manual',
      status: 'informado',
      valor: v.valor,
      taxaTutor: v.taxaTutor,
      centavos,
      totalTutor: v.totalTutor + centavos,
      comissao: v.comissao,
      repasse: v.repasse,
      txid: txidDoPedido(pedido.id),
      ...(semTaxa ? { cupom: 'primeiro_pedido' } : {}),
      informadoEm: serverTimestamp(),
    });
  }
  avisarAdmins(cfg, pedido.id, 'Pix para conferir 💰', `${pedido.tutorNome.split(' ')[0]} avisou o pagamento de ${pedido.pet.nome}. Confira no extrato.`);
  void notificar(
    pedido.prestadorId,
    'pagamento',
    { titulo: 'Tutor informou o pagamento', corpo: `Estamos conferindo o Pix do serviço com ${pedido.pet.nome}. Avisamos quando confirmar.`, url: `/pedido/${pedido.id}` },
    { pedidoId: pedido.id },
  );
}

/** Prestador: salva o Pix para receber os repasses. */
export function salvarChavePrestador(uid: string, tipoChave: TipoChave, chavePix: string, titular: string) {
  return setDoc(doc(db, 'recebedores', uid), { tipoChave, chavePix, titular: titular.trim(), atualizadoEm: serverTimestamp() }, { merge: true });
}

/** Prestador pode aceitar? Manual: chave Pix cadastrada. Pagar.me: recebimentoOk no perfil. */
export async function podeReceber(uid: string, cfg: ConfigPagamentos, recebimentoOk?: boolean) {
  if (!cfg.ativo) return true;
  if (cfg.modo === 'pagarme') return !!recebimentoOk;
  const r = (await getDoc(doc(db, 'recebedores', uid))).data();
  return !!r?.chavePix;
}

// ---------- Admin (Pix manual) ----------

export function watchPagamentosPorStatus(status: StatusPagamento, cb: (lista: Pagamento[]) => void) {
  const q = query(collection(db, 'pagamentos'), where('status', '==', status));
  return onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Pagamento) }))
          .sort((a, b) => (a.informadoEm?.toMillis() ?? 0) - (b.informadoEm?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

const avisoAdmin = (paraUid: string, pedidoId: string, titulo: string, corpo: string) =>
  // Sem pedidoId: o admin não é parte do pedido (as regras aceitam aviso de admin sem vínculo).
  notificar(paraUid, 'pagamento', { titulo, corpo, url: `/pedido/${pedidoId}` });

/** Admin: achou o Pix no extrato. Libera o serviço (pedido.pagamento = pago). */
export async function confirmarPagamento(p: Pagamento & { id: string }) {
  const b = writeBatch(db);
  b.update(doc(db, 'pagamentos', p.id), { status: 'pago', confirmadoEm: serverTimestamp(), motivo: '' });
  b.update(doc(db, 'pedidos', p.id), { pagamento: 'pago' });
  await b.commit();
  void avisoAdmin(p.tutorId, p.id, 'Pagamento confirmado ✅', 'Recebemos seu Pix. O serviço está garantido.');
  void avisoAdmin(p.prestadorId, p.id, 'Pagamento confirmado 💰', 'O tutor pagou. Já pode sair no horário combinado.');
}

/** Admin: não achou o Pix. O tutor vê o motivo e pode avisar de novo. */
export async function recusarPagamento(p: Pagamento & { id: string }, motivo: string) {
  await updateDoc(doc(db, 'pagamentos', p.id), { status: 'recusado', motivo: motivo.trim() });
  void avisoAdmin(p.tutorId, p.id, 'Pix não encontrado', motivo.trim() || 'Não encontramos o seu Pix. Confira e avise de novo.');
}

/** Admin: transferiu a parte do prestador. */
export async function marcarRepasse(p: Pagamento & { id: string }) {
  await updateDoc(doc(db, 'pagamentos', p.id), { repassadoEm: serverTimestamp() });
  void avisoAdmin(p.prestadorId, p.id, 'Repasse enviado 💸', `Enviamos o Pix do serviço para a sua chave cadastrada.`);
}

/** Admin: devolveu o Pix ao tutor (pedido pago que não aconteceu). */
export async function marcarEstorno(p: Pagamento & { id: string }) {
  const b = writeBatch(db);
  b.update(doc(db, 'pagamentos', p.id), { status: 'estornado', estornadoEm: serverTimestamp() });
  b.update(doc(db, 'pedidos', p.id), { pagamento: 'estornado' });
  await b.commit();
  void avisoAdmin(p.tutorId, p.id, 'Valor devolvido', 'Devolvemos o Pix do serviço que não aconteceu.');
}

// ---------- Gorjeta (100% para o prestador) ----------

/** Tutor: avisa que mandou a gorjeta (pedido pago pelo app e concluído). */
export async function informarGorjeta(pedido: Pedido, valor: number, cfg: ConfigPagamentos) {
  await updateDoc(doc(db, 'pagamentos', pedido.id), {
    gorjeta: valor,
    gorjetaCentavos: centavosDe(pedido.id, 'gorjeta'),
    gorjetaStatus: 'informada',
    gorjetaEm: serverTimestamp(),
  });
  avisarAdmins(cfg, pedido.id, 'Gorjeta para conferir', `Gorjeta de ${(valor / 100).toFixed(2).replace('.', ',')} no serviço de ${pedido.pet.nome}.`);
}

export function watchGorjetasPorStatus(status: 'informada' | 'confirmada', cb: (lista: Pagamento[]) => void) {
  const q = query(collection(db, 'pagamentos'), where('gorjetaStatus', '==', status));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Pagamento) })).filter((p) => status !== 'confirmada' || !p.gorjetaRepassadaEm)),
    () => cb([]),
  );
}

export async function confirmarGorjeta(p: Pagamento & { id: string }, recebeu: boolean) {
  await updateDoc(doc(db, 'pagamentos', p.id), { gorjetaStatus: recebeu ? 'confirmada' : 'recusada' });
  if (!recebeu) void avisoAdmin(p.tutorId, p.id, 'Gorjeta não encontrada', 'Não encontramos o Pix da gorjeta. Confira e envie de novo.');
}

export async function marcarRepasseGorjeta(p: Pagamento & { id: string }) {
  await updateDoc(doc(db, 'pagamentos', p.id), { gorjetaRepassadaEm: serverTimestamp() });
  void avisoAdmin(p.prestadorId, p.id, 'Você ganhou uma gorjeta! 🎉', `O tutor mandou uma gorjeta e já enviamos para a sua chave Pix.`);
}
