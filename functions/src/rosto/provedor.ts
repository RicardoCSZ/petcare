/**
 * Contrato de qualquer serviço de comparação facial. Trocar Rekognition por Unico, idwall etc.
 * é implementar esta interface e mudar a escolha em `index.ts` — o resto não muda.
 */
export type SituacaoRosto =
  /** Mesmo rosto com alta similaridade. */
  | 'confere'
  /** Rosto parecido, mas abaixo do limite: o admin olha com atenção. */
  | 'duvidoso'
  /** Rostos diferentes. */
  | 'nao_confere'
  /** Não achou rosto na selfie ou no documento (foto ruim, escura, cortada). */
  | 'sem_rosto';

export interface ResultadoComparacao {
  situacao: SituacaoRosto;
  /** 0 a 100; null quando não houve comparação. */
  similaridade: number | null;
  /** Quantos rostos apareceram na selfie (o normal é 2: a pessoa e a foto do documento). */
  rostosNaSelfie: number | null;
  provedor: string;
}

export interface ProvedorRosto {
  readonly nome: string;
  /**
   * Compara o rosto da pessoa na selfie com o rosto do documento.
   * Na selfie também aparece o documento: o rosto MAIOR é o da pessoa.
   */
  comparar(selfie: Buffer, documento: Buffer): Promise<ResultadoComparacao>;
}

/** Limites de similaridade (0–100). Ajuste aqui depois de ver casos reais. */
export const LIMITE_CONFERE = 90;
export const LIMITE_DUVIDOSO = 70;

export function classificar(similaridade: number): SituacaoRosto {
  if (similaridade >= LIMITE_CONFERE) return 'confere';
  if (similaridade >= LIMITE_DUVIDOSO) return 'duvidoso';
  return 'nao_confere';
}
