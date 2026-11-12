import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, writeBatch, type Timestamp } from 'firebase/firestore';

import { avisarFoto } from './avisos';
import { idConversa } from './chat';
import { db } from './firebase';
import { notificar, type Ref } from './notificacoes';
import type { Pedido, StatusAgendamento, StatusPedido } from './types';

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

// ---------- Fotos do pet shop ----------

/** Status em que a loja pode mandar foto: com o pet na loja (espelhado em firestore.rules). */
export const STATUS_FOTO_LOJA: (StatusPedido & StatusAgendamento)[] = ['no_petshop', 'servico_iniciado', 'pronto_retorno'];

/** Onde ficam as fotos: no transporte (pedidos/{id}/fotos, junto com as do motorista) ou no agendamento direto. */
export interface AlvoFotoLoja {
  colecao: 'pedidos' | 'agendamentosLoja';
  id: string;
  tutorId: string;
  petNome: string;
  lojaNome: string;
}

export function watchFotosLoja(colecao: AlvoFotoLoja['colecao'], id: string, cb: (fotos: FotoServico[]) => void) {
  const q = query(collection(db, colecao, id, 'fotos'), orderBy('criadoEm', 'asc'));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FotoServico)),
    () => cb([]),
  );
}

/** Loja manda foto do pet (ex.: banho pronto) e avisa o tutor e os co-tutores. */
export async function enviarFotoLoja(alvo: AlvoFotoLoja, uid: string, imagem: string, legenda: string) {
  if (imagem.length > MAX_FOTO) throw new Error('muito-grande');
  const texto = legenda.trim().slice(0, 200);
  await addDoc(collection(db, alvo.colecao, alvo.id, 'fotos'), { autorId: uid, imagem, legenda: texto, criadoEm: serverTimestamp() });
  const ref: Ref = alvo.colecao === 'pedidos' ? { pedidoId: alvo.id } : { agendamentoId: alvo.id };
  void notificar(
    alvo.tutorId,
    'foto',
    {
      titulo: `📷 Foto de ${alvo.petNome}`,
      corpo: texto || `${alvo.lojaNome} mandou uma foto de ${alvo.petNome}.`,
      url: alvo.colecao === 'pedidos' ? `/pedido/${alvo.id}` : `/agendamento-loja/${alvo.id}`,
    },
    ref,
    { familia: true },
  );
}

export function excluirFotoLoja(colecao: AlvoFotoLoja['colecao'], id: string, fotoId: string) {
  return deleteDoc(doc(db, colecao, id, 'fotos', fotoId));
}
