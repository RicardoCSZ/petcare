import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';

import type { ProvedorRosto } from './rosto/provedor';
import { ProvedorRekognition } from './rosto/rekognition';

export { fecharPedidosEsquecidos } from './fechamento';
export { criarPix, estornarPedidoDesfeito, salvarRecebedor, webhookPagarme } from './pagamentos';

initializeApp();
const db = getFirestore();

// Mesma região do Firestore (São Paulo).
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 5 });

const AWS_ACCESS_KEY_ID = defineSecret('AWS_ACCESS_KEY_ID');
const AWS_SECRET_ACCESS_KEY = defineSecret('AWS_SECRET_ACCESS_KEY');
/** Região do Rekognition (us-east-1 por padrão). */
const AWS_REGIAO_REKOGNITION = defineString('AWS_REGIAO_REKOGNITION', { default: 'us-east-1' });

function provedor(): ProvedorRosto {
  return new ProvedorRekognition({
    regiao: AWS_REGIAO_REKOGNITION.value(),
    accessKeyId: AWS_ACCESS_KEY_ID.value(),
    secretAccessKey: AWS_SECRET_ACCESS_KEY.value(),
  });
}

/** "data:image/jpeg;base64,AAAA" → bytes. */
function bytesDaImagem(dataUri: unknown): Buffer | null {
  if (typeof dataUri !== 'string') return null;
  const i = dataUri.indexOf('base64,');
  const b64 = i >= 0 ? dataUri.slice(i + 7) : dataUri;
  const buf = Buffer.from(b64, 'base64');
  return buf.length > 0 ? buf : null;
}

/**
 * Sempre que a selfie ou o documento com foto do prestador é enviado (ou trocado), compara os
 * rostos e grava em verificacaoRosto/{uid}. Só admins leem; ninguém escreve pelo app.
 * O resultado AJUDA o admin — não aprova nem recusa sozinho.
 */
export const compararRostoVerificacao = onDocumentWritten(
  { document: 'verificacaoImagens/{id}', secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY], memory: '512MiB', timeoutSeconds: 60 },
  async (event) => {
    const id = event.params.id;
    const sep = id.lastIndexOf('_');
    const uid = id.slice(0, sep);
    const tipo = id.slice(sep + 1);
    if (tipo !== 'selfie' && tipo !== 'identidade') return;

    const ref = db.doc(`verificacaoRosto/${uid}`);
    const [selfieSnap, docSnap] = await Promise.all([
      db.doc(`verificacaoImagens/${uid}_selfie`).get(),
      db.doc(`verificacaoImagens/${uid}_identidade`).get(),
    ]);
    const selfie = bytesDaImagem(selfieSnap.get('imagem'));
    const documento = bytesDaImagem(docSnap.get('imagem'));

    // Falta uma das duas (ainda não enviou, ou apagou ao excluir a conta).
    if (!selfie || !documento) {
      await ref.delete().catch(() => undefined);
      return;
    }

    try {
      const r = await provedor().comparar(selfie, documento);
      await ref.set({ uid, ...r, erro: FieldValue.delete(), comparadoEm: FieldValue.serverTimestamp() }, { merge: true });
      logger.info('rosto comparado', { uid, situacao: r.situacao, similaridade: r.similaridade });
    } catch (e) {
      logger.error('falha ao comparar rosto', { uid, erro: String(e) });
      await ref.set({ uid, situacao: 'erro', erro: 'Não foi possível comparar agora.', comparadoEm: FieldValue.serverTimestamp() }, { merge: true });
    }
  },
);
