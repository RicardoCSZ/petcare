import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { db, functions } from './firebase';

/**
 * Pagamento dentro do app (Pagar.me, Pix com divisão automática): o servidor (functions/)
 * cria a cobrança e marca o pedido como pago pelo webhook. O app só lê e chama as funções.
 * Tudo desligado enquanto config/pagamentos.ativo não for true.
 */

export type StatusPagamento = 'pendente' | 'pago' | 'falhou' | 'cancelado' | 'estornando' | 'estornado';

export interface Pagamento {
  pedidoId: string;
  tutorId: string;
  prestadorId: string;
  valor: number;
  valorPrestador: number;
  valorApp: number;
  metodo: 'pix';
  status: StatusPagamento;
  pixCodigo?: string;
  pixImagem?: string | null;
  expiraEm?: Timestamp;
  criadoEm?: Timestamp;
}

export interface Recebedor {
  recipientId: string;
  banco: string;
  contaFinal: string;
  tipoConta: 'checking' | 'savings';
}

export const STATUS_PAGAMENTO: Record<StatusPagamento, string> = {
  pendente: 'Aguardando pagamento',
  pago: 'Pago',
  falhou: 'Pagamento não concluído',
  cancelado: 'Cobrança cancelada',
  estornando: 'Devolvendo o valor',
  estornado: 'Valor devolvido',
};

/** Liga/desliga geral (documento config/pagamentos, editado no console). */
export function watchPagamentosAtivos(cb: (ativo: boolean) => void) {
  return onSnapshot(
    doc(db, 'config', 'pagamentos'),
    (s) => cb(s.data()?.ativo === true),
    () => cb(false),
  );
}

export function watchPagamento(pedidoId: string, cb: (p: Pagamento | null) => void) {
  return onSnapshot(
    doc(db, 'pagamentos', pedidoId),
    (s) => cb(s.exists() ? (s.data() as Pagamento) : null),
    () => cb(null),
  );
}

export function watchRecebedor(uid: string, cb: (r: Recebedor | null) => void) {
  return onSnapshot(
    doc(db, 'recebedores', uid),
    (s) => cb(s.exists() ? (s.data() as Recebedor) : null),
    () => cb(null),
  );
}

/** CPF já usado num Pix anterior (para não pedir de novo). */
export function watchTemCpf(uid: string, cb: (tem: boolean) => void) {
  return onSnapshot(
    doc(db, 'pagadores', uid),
    (s) => cb(!!s.data()?.cpf),
    () => cb(false),
  );
}

/** Mensagem do servidor (HttpsError) ou genérica. */
export function mensagemErro(e: unknown) {
  const m = (e as { message?: string })?.message;
  return m && !/internal/i.test(m) ? m : 'Não foi possível concluir. Tente novamente.';
}

export async function pagarComPix(pedidoId: string, cpf?: string) {
  await httpsCallable(functions, 'pagarComPix')({ pedidoId, ...(cpf && { cpf }) });
}

export interface DadosRecebimento {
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

export async function cadastrarRecebedor(d: DadosRecebimento) {
  await httpsCallable(functions, 'cadastrarRecebedor')(d);
}
