import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { COMISSAO_PRESTADOR, TAXA_TUTOR } from './comissao';
import { db } from './firebase';
import { notificar } from './notificacoes';
import { centavosDe, type ConfigPagamentos } from './pagamentos';
import { txidDoPedido } from './pix';
import type { Pedido, Perfil } from './types';

/**
 * Pacotes de passeio: o tutor compra N passeios com um prestador, com desconto, num Pix só (modo manual).
 * Depois de confirmado pelo admin, cada passeio pedido a esse prestador, com a mesma duração, é pago com
 * 1 crédito do pacote (pagamentos/{pedidoId} com pacoteId). Espelho das regras em firestore.rules
 * (match /pacotes e o ramo "pacote" de /pagamentos) — mantenha iguais.
 */

export const OPCOES_PACOTE: { quantidade: number; desconto: number }[] = [
  { quantidade: 4, desconto: 0.05 },
  { quantidade: 8, desconto: 0.1 },
  { quantidade: 12, desconto: 0.15 },
];
export const DURACOES_PACOTE = [30, 60] as const;
export const VALIDADE_DIAS = 90;

export type StatusPacote = 'informado' | 'recusado' | 'pago' | 'estornado';

/** pacotes/{id} — o tutor, o prestador e os admins leem. Valores em centavos. */
export interface Pacote {
  id: string;
  tutorId: string;
  tutorNome: string;
  prestadorId: string;
  prestadorNome: string;
  tipo: 'passeio';
  duracaoMin: number;
  quantidade: number;
  usados: number;
  /** Preço de 1 passeio do prestador na compra. */
  valorUnit: number;
  desconto: number;
  descontoValor: number;
  /** Preço do pacote (com desconto), base da taxa e da comissão. */
  valor: number;
  taxaTutor: number;
  /** Centavos de identificação (já somados em totalTutor). */
  centavos?: number;
  totalTutor: number;
  comissao: number;
  repasse: number;
  status: StatusPacote;
  txid: string;
  motivo?: string;
  ultimoPedido?: string;
  informadoEm?: Timestamp;
  confirmadoEm?: Timestamp;
  validoAte?: Timestamp;
}

/** Valores de um pacote (mesmas contas que as regras conferem). `centavos`: identificação do Pix. */
export function calcularPacote(valorUnit: number, quantidade: number, centavos = 0) {
  const desconto = OPCOES_PACOTE.find((o) => o.quantidade === quantidade)?.desconto ?? 0;
  const bruto = valorUnit * quantidade;
  const descontoValor = Math.round(bruto * desconto);
  const valor = bruto - descontoValor;
  const taxaTutor = Math.round(valor * TAXA_TUTOR);
  const comissao = Math.round(valor * COMISSAO_PRESTADOR);
  return { desconto, bruto, descontoValor, valor, taxaTutor, centavos, totalTutor: valor + taxaTutor + centavos, comissao, repasse: valor - comissao };
}

/** Repasse ao prestador por passeio feito com o pacote. */
export const repassePorPasseio = (p: Pick<Pacote, 'repasse' | 'quantidade'>) => Math.round(p.repasse / p.quantidade);

export const precoPasseio = (prestador: Perfil, duracaoMin: number) =>
  duracaoMin === 30 ? (prestador.precos?.passeio30 ?? null) : duracaoMin === 60 ? (prestador.precos?.passeio60 ?? null) : null;

export const txidPacote = (id: string) => `PK${id.replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 25);
export const novoIdPacote = () => doc(collection(db, 'pacotes')).id;

export const saldo = (p: Pacote) => p.quantidade - p.usados;
export const vigente = (p: Pacote, agora = Date.now()) =>
  p.status === 'pago' && saldo(p) > 0 && !!p.validoAte && p.validoAte.toMillis() > agora;

export function watchMeusPacotes(tutorId: string, cb: (l: Pacote[]) => void) {
  return onSnapshot(
    query(collection(db, 'pacotes'), where('tutorId', '==', tutorId)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Pacote).sort((a, b) => (b.informadoEm?.toMillis() ?? 0) - (a.informadoEm?.toMillis() ?? 0))),
    () => cb([]),
  );
}

/** Pacote que paga este pedido (mesmo prestador e duração, com saldo e na validade). */
export function pacoteParaPedido(pedido: Pedido, meus: Pacote[]) {
  if (pedido.tipo !== 'passeio') return null;
  return (
    meus
      .filter((p) => p.prestadorId === pedido.prestadorId && p.duracaoMin === pedido.duracaoMin && vigente(p))
      // O que vence primeiro.
      .sort((a, b) => (a.validoAte?.toMillis() ?? 0) - (b.validoAte?.toMillis() ?? 0))[0] ?? null
  );
}

/** Tutor: "já paguei" o pacote (cria o pedido de conferência). */
export async function comprarPacote(
  id: string,
  tutor: { uid: string; nome: string },
  prestador: Perfil,
  duracaoMin: number,
  quantidade: number,
  cfg: ConfigPagamentos,
) {
  const valorUnit = precoPasseio(prestador, duracaoMin);
  if (!valorUnit) throw new Error('sem-preco');
  const v = calcularPacote(valorUnit, quantidade, centavosDe(id, 'pacote'));
  await setDoc(doc(db, 'pacotes', id), {
    tutorId: tutor.uid,
    tutorNome: tutor.nome,
    prestadorId: prestador.id,
    prestadorNome: prestador.nome,
    tipo: 'passeio',
    duracaoMin,
    quantidade,
    usados: 0,
    valorUnit,
    desconto: v.desconto,
    descontoValor: v.descontoValor,
    valor: v.valor,
    taxaTutor: v.taxaTutor,
    centavos: v.centavos,
    totalTutor: v.totalTutor,
    comissao: v.comissao,
    repasse: v.repasse,
    status: 'informado',
    txid: txidPacote(id),
    informadoEm: serverTimestamp(),
  });
  for (const uid of cfg.avisarAdmins ?? []) {
    void notificar(uid, 'pagamento', { titulo: 'Pacote para conferir 💰', corpo: `${tutor.nome.split(' ')[0]} comprou ${quantidade} passeios.`, url: '/admin-pagamentos' });
  }
}

/** Tutor: o admin não achou o Pix; avisa de novo. */
export const reenviarPacote = (id: string) => updateDoc(doc(db, 'pacotes', id), { status: 'informado', informadoEm: serverTimestamp(), motivo: '' });

/** Tutor: paga o pedido com 1 crédito do pacote (pagamento + crédito + pedido no mesmo lote; as regras conferem). */
export async function usarPacote(pedido: Pedido, pacote: Pacote) {
  const b = writeBatch(db);
  b.set(doc(db, 'pagamentos', pedido.id), {
    tutorId: pedido.tutorId,
    prestadorId: pedido.prestadorId,
    tutorNome: pedido.tutorNome,
    prestadorNome: pedido.prestadorNome,
    descricao: `passeio · ${pedido.pet.nome} (pacote)`.slice(0, 80),
    modo: 'manual',
    status: 'pago',
    pacoteId: pacote.id,
    valor: pedido.valor,
    taxaTutor: 0,
    totalTutor: 0,
    comissao: 0,
    repasse: repassePorPasseio(pacote),
    txid: txidDoPedido(pedido.id),
    informadoEm: serverTimestamp(),
    confirmadoEm: serverTimestamp(),
  });
  b.update(doc(db, 'pacotes', pacote.id), { usados: pacote.usados + 1, ultimoPedido: pedido.id });
  b.update(doc(db, 'pedidos', pedido.id), { pagamento: 'pago' });
  await b.commit();
  void notificar(
    pedido.prestadorId,
    'pagamento',
    { titulo: 'Passeio pago com pacote ✅', corpo: `O passeio com ${pedido.pet.nome} foi pago com o pacote. Já pode sair no horário.`, url: `/pedido/${pedido.id}` },
    { pedidoId: pedido.id },
  );
}

// ---------- Admin ----------

export function watchPacotesPorStatus(status: StatusPacote, cb: (l: Pacote[]) => void) {
  return onSnapshot(
    query(collection(db, 'pacotes'), where('status', '==', status)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Pacote)),
    () => cb([]),
  );
}

export function watchTodosPacotes(cb: (l: Pacote[]) => void) {
  return onSnapshot(
    collection(db, 'pacotes'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Pacote)),
    () => cb([]),
  );
}

const aviso = (uid: string, titulo: string, corpo: string) => notificar(uid, 'pagamento', { titulo, corpo, url: '/pacotes' });

export async function confirmarPacote(p: Pacote) {
  const validoAte = Timestamp.fromMillis(Date.now() + VALIDADE_DIAS * 86_400_000);
  await updateDoc(doc(db, 'pacotes', p.id), { status: 'pago', confirmadoEm: serverTimestamp(), validoAte, motivo: '' });
  void aviso(p.tutorId, 'Pacote liberado 🎉', `Seus ${p.quantidade} passeios com ${p.prestadorNome.split(' ')[0]} estão disponíveis por ${VALIDADE_DIAS} dias.`);
  void aviso(p.prestadorId, 'Novo pacote de passeios', `${p.tutorNome.split(' ')[0]} comprou ${p.quantidade} passeios com você.`);
}

export async function recusarPacote(p: Pacote, motivo: string) {
  await updateDoc(doc(db, 'pacotes', p.id), { status: 'recusado', motivo: motivo.trim() });
  void aviso(p.tutorId, 'Pix do pacote não encontrado', motivo.trim() || 'Confira o Pix e avise de novo.');
}

/** Pedido pago com pacote que não aconteceu: o crédito volta ao pacote. */
export async function devolverCredito(pagamentoId: string, pacote: Pacote) {
  const b = writeBatch(db);
  b.update(doc(db, 'pacotes', pacote.id), { usados: Math.max(0, pacote.usados - 1) });
  b.update(doc(db, 'pagamentos', pagamentoId), { status: 'estornado', estornadoEm: serverTimestamp() });
  b.update(doc(db, 'pedidos', pagamentoId), { pagamento: 'estornado' });
  await b.commit();
  void aviso(pacote.tutorId, 'Passeio devolvido ao pacote', 'O passeio que não aconteceu voltou para o seu pacote.');
}

export function watchPacote(id: string, cb: (p: Pacote | null) => void) {
  return onSnapshot(
    doc(db, 'pacotes', id),
    (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as Pacote) : null),
    () => cb(null),
  );
}
