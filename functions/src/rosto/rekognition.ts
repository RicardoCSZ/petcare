import { CompareFacesCommand, DetectFacesCommand, InvalidParameterException, RekognitionClient } from '@aws-sdk/client-rekognition';

import { classificar, type ProvedorRosto, type ResultadoComparacao } from './provedor';

/**
 * AWS Rekognition (CompareFaces). As imagens vão nos bytes da requisição e não ficam guardadas na AWS.
 * No CompareFaces, a AWS usa o MAIOR rosto da imagem de origem; por isso a origem é a selfie
 * (a pessoa aparece maior que a foto do documento que ela segura) e o alvo é o documento.
 */
export class ProvedorRekognition implements ProvedorRosto {
  readonly nome = 'aws-rekognition';
  private readonly cliente: RekognitionClient;

  constructor(cfg: { regiao: string; accessKeyId: string; secretAccessKey: string }) {
    this.cliente = new RekognitionClient({
      region: cfg.regiao,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
    });
  }

  async comparar(selfie: Buffer, documento: Buffer): Promise<ResultadoComparacao> {
    const base = { provedor: this.nome };

    const detectados = await this.cliente.send(new DetectFacesCommand({ Image: { Bytes: selfie }, Attributes: ['DEFAULT'] }));
    const rostosNaSelfie = detectados.FaceDetails?.length ?? 0;
    if (rostosNaSelfie === 0) return { ...base, situacao: 'sem_rosto', similaridade: null, rostosNaSelfie };

    try {
      const r = await this.cliente.send(
        new CompareFacesCommand({
          SourceImage: { Bytes: selfie },
          TargetImage: { Bytes: documento },
          // 0: devolve a similaridade mesmo quando baixa (a classificação é nossa).
          SimilarityThreshold: 0,
          QualityFilter: 'AUTO',
        }),
      );
      const melhor = Math.max(0, ...(r.FaceMatches ?? []).map((m) => m.Similarity ?? 0));
      const achouNoDocumento = (r.FaceMatches?.length ?? 0) + (r.UnmatchedFaces?.length ?? 0) > 0;
      if (!achouNoDocumento) return { ...base, situacao: 'sem_rosto', similaridade: null, rostosNaSelfie };
      const similaridade = Math.round(melhor * 10) / 10;
      return { ...base, situacao: classificar(similaridade), similaridade, rostosNaSelfie };
    } catch (e) {
      // A AWS responde InvalidParameter quando não há rosto utilizável em uma das imagens.
      if (e instanceof InvalidParameterException) return { ...base, situacao: 'sem_rosto', similaridade: null, rostosNaSelfie };
      throw e;
    }
  }
}
