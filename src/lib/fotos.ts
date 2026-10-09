import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, writeBatch, type Timestamp } from 'firebase/firestore';

import { avisarFoto } from './avisos';
import { idConversa } from './chat';
import { db } from './firebase';
import type { Pedido, StatusPedido } from './types';

/**
 * Fotos que o prestador manda durante o serviço: pedidos/{id}/fotos/{fotoId}.
 * Só as partes do pedido veem; só o prestador envia, e só com o serviço ativo (regras).
 * JPEG em data URI (sem Storage no plano Spark), reduzido para caber num documento.
 */

export interface FotoServico {
  id: string;
  autorId: string;
  imagem: string;
  legenda: string;
  criadoEm?: Timestamp;
}

/** Qualidade das fotos do passeio: boa no celular, ~100–250 KB. */
export const IMAGEM_SERVICO = { largura: 1080, qualidade: 0.6 };
export const MAX_FOTO = 400_000;

/** Status em que o prestador pode mandar foto: só com o pet sob seus cuidados (espelhado em firestore.rules). */
export const STATUS_COM_FOTO: StatusPedido[] = ['em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando'];

export function watchFotos(pedidoId: string, cb: (fotos: FotoServico[]) => void) {
  const q = query(collection(db, 'pedidos', pedidoId, 'fotos'), orderBy('criadoEm', 'asc'));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FotoServico)),
    () => cb([]),
  );
}

/**
 * Envia a foto e avisa o tutor no chat ("📷 … enviou uma foto"), no mesmo batch.
 * Se a conversa ainda não existir (pedido antigo), manda só a foto.
 */
export async function enviarFoto(pedido: Pedido, uid: string, imagem: string, legenda: string) {
  if (imagem.length > MAX_FOTO) throw new Error('muito-grande');
  const cid = idConversa(pedido.tutorId, pedido.prestadorId);
  const comAviso = (await getDoc(doc(db, 'conversas', cid)).catch(() => null))?.exists() ?? false;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'pedidos', pedido.id, 'fotos')), {
    autorId: uid,
    imagem,
    legenda: legenda.trim().slice(0, 200),
    criadoEm: serverTimestamp(),
  });
  if (comAviso) {
    const texto = `📷 ${pedido.prestadorNome.split(' ')[0]} enviou uma foto de ${pedido.pet.nome}${legenda.trim() ? `: ${legenda.trim().slice(0, 150)}` : ''}`;
    batch.set(doc(collection(db, 'conversas', cid, 'mensagens')), { remetenteId: uid, texto, criadoEm: serverTimestamp() });
    batch.update(doc(db, 'conversas', cid), {
      ultimaMensagem: texto.slice(0, 200),
      ultimoRemetente: uid,
      atualizadoEm: serverTimestamp(),
      [`lidoEm.${uid}`]: serverTimestamp(),
    });
  }
  await batch.commit();
  void avisarFoto(pedido, legenda);
}

export function excluirFoto(pedidoId: string, fotoId: string) {
  return deleteDoc(doc(db, 'pedidos', pedidoId, 'fotos', fotoId));
}
