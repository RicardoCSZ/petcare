/**
 * Comissão do Petrilha, cobrada das duas partes (espelho de src/lib/comissao.ts (app) — mantenha iguais):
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

export function calcularValores(valor: number): Valores {
  const taxaTutor = Math.round(valor * TAXA_TUTOR);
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
