/**
 * Comissão do Petrilha, cobrada das duas partes (espelho de functions/src/comissao.ts — mantenha iguais):
 * - tutor: taxa de serviço somada ao preço do prestador;
 * - prestador: comissão descontada do preço dele.
 * Valores em centavos. A tarifa do Pix sai da parte da plataforma.
 */
export const TAXA_TUTOR = 0.05;
export const COMISSAO_PRESTADOR = 0.08;

export interface Valores {
  /** Preço do prestador (pedido.valor). */
  valor: number;
  /** Taxa de serviço paga pelo tutor. */
  taxaTutor: number;
  /** O que o tutor paga. */
  totalTutor: number;
  /** Comissão descontada do prestador. */
  comissao: number;
  /** O que o prestador recebe. */
  repasse: number;
  /** Parte da plataforma (antes da tarifa do Pix). */
  plataforma: number;
}

/** `semTaxa`: promoção de primeiro pedido (o tutor não paga a taxa de serviço). */
export function calcularValores(valor: number, { semTaxa = false }: { semTaxa?: boolean } = {}): Valores {
  const taxaTutor = semTaxa ? 0 : Math.round(valor * TAXA_TUTOR);
  const comissao = Math.round(valor * COMISSAO_PRESTADOR);
  return {
    valor,
    taxaTutor,
    totalTutor: valor + taxaTutor,
    comissao,
    repasse: valor - comissao,
    plataforma: taxaTutor + comissao,
  };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Quanto o prestador ganhou com o pedido: líquido se pago pelo app, cheio se pago direto a ele. */
export const ganhoPrestador = (p: { valor: number; pagamento?: string }) => (p.pagamento === 'pago' ? calcularValores(p.valor).repasse : p.valor);

/** Gorjeta: valores sugeridos (centavos). Vai 100% para o prestador. */
export const GORJETAS = [500, 1000, 2000];
