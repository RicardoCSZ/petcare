import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type WriteBatch,
} from 'firebase/firestore';

import { avisarMensagem } from './avisos';
import { db, erroListener } from './firebase';
import type { Pedido } from './types';

/**
 * Chat tutor ↔ prestador (uma conversa por par, como no CareLink).
 * conversas/{uidA_uidB} — só os dois participantes leem; só nasce/atualiza ligada a um pedido entre
 * eles (as regras conferem), então ninguém abre conversa com um prestador sem ter feito pedido.
 * conversas/{id}/mensagens/{id} — texto, remetente e horário do servidor.
 */

export interface Conversa {
  id: string;
  participantes: [string, string];
  /** Nome de cada participante (para a lista não precisar buscar perfis). */
  info: Record<string, { nome: string }>;
  /** Pedido mais recente entre os dois. */
  pedidoId: string;
  ultimaMensagem?: string;
  ultimoRemetente?: string;
  atualizadoEm?: Timestamp;
  lidoEm?: Record<string, Timestamp>;
}

export interface Mensagem {
  id: string;
  remetenteId: string;
  texto: string;
  criadoEm?: Timestamp;
}

export const idConversa = (a: string, b: string) => [a, b].sort().join('_');

/**
 * Cria a conversa do pedido, ou liga a existente ao pedido mais recente. Com `batch`, vai junto com
 * o pedido (as regras conferem que o pedido é entre os dois). Devolve o id da conversa.
 */
export async function abrirConversa(
  p: Pick<Pedido, 'id' | 'tutorId' | 'tutorNome' | 'prestadorId' | 'prestadorNome'>,
  batch?: WriteBatch,
) {
  const id = idConversa(p.tutorId, p.prestadorId);
  const dados = {
    participantes: [p.tutorId, p.prestadorId].sort(),
    info: { [p.tutorId]: { nome: p.tutorNome }, [p.prestadorId]: { nome: p.prestadorNome } },
    pedidoId: p.id,
  };
  const ref = doc(db, 'conversas', id);
  if (batch) batch.set(ref, dados, { merge: true });
  else await setDoc(ref, dados, { merge: true });
  return id;
}

export function watchConversas(uid: string, cb: (lista: Conversa[]) => void) {
  const q = query(collection(db, 'conversas'), where('participantes', 'array-contains', uid));
  return onSnapshot(q, (snap) =>
    cb(
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as Conversa)
        .sort((a, b) => (b.atualizadoEm?.toMillis() ?? 0) - (a.atualizadoEm?.toMillis() ?? 0)),
    ),
    erroListener,
  );
}

export function watchConversa(id: string, cb: (c: Conversa | null) => void) {
  return onSnapshot(
    doc(db, 'conversas', id),
    (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as Conversa) : null),
    () => cb(null),
  );
}

export function watchMensagens(conversaId: string, cb: (lista: Mensagem[]) => void) {
  const q = query(collection(db, 'conversas', conversaId, 'mensagens'), orderBy('criadoEm', 'asc'));
  return onSnapshot(q, { includeMetadataChanges: false }, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Mensagem)));
}

export async function enviarMensagem(c: Conversa, uid: string, texto: string, meuNome?: string) {
  const t = texto.trim();
  if (!t) return;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'conversas', c.id, 'mensagens')), { remetenteId: uid, texto: t, criadoEm: serverTimestamp() });
  batch.update(doc(db, 'conversas', c.id), {
    ultimaMensagem: t.slice(0, 200),
    ultimoRemetente: uid,
    atualizadoEm: serverTimestamp(),
    [`lidoEm.${uid}`]: serverTimestamp(),
  });
  await batch.commit();
  const outro = outroParticipante(c, uid);
  void avisarMensagem(outro, meuNome ?? c.info[uid]?.nome ?? 'Nova mensagem', t, c.id);
}

export function marcarLida(conversaId: string, uid: string) {
  return updateDoc(doc(db, 'conversas', conversaId), { [`lidoEm.${uid}`]: serverTimestamp() });
}

/** Última mensagem é do outro e chegou depois da última leitura. */
export function naoLida(c: Conversa, uid: string) {
  if (!c.ultimaMensagem || c.ultimoRemetente === uid || !c.atualizadoEm) return false;
  const lido = c.lidoEm?.[uid];
  return !lido || lido.toMillis() < c.atualizadoEm.toMillis();
}

export const outroParticipante = (c: Conversa, uid: string) => c.participantes.find((p) => p !== uid) ?? '';
