import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import { notificar } from './notificacoes';
import type { Pedido } from './types';

/**
 * Relato de problema num pedido: problemas/{pedidoId}_{autorId} — um por pessoa por pedido.
 * Só o autor e os admins leem; só admins mudam o status e respondem.
 */

export type CategoriaProblema =
  | 'atraso'
  | 'nao_compareceu'
  | 'pet_ferido'
  | 'pet_perdido'
  | 'pet_agressivo'
  | 'tutor_ausente'
  | 'endereco_errado'
  | 'comportamento'
  | 'cobranca'
  | 'outro';

export type StatusProblema = 'aberto' | 'em_analise' | 'resolvido';

export interface Problema {
  id: string;
  pedidoId: string;
  autorId: string;
  autorNome: string;
  papelAutor: 'tutor' | 'prestador';
  /** A outra parte do pedido (de quem se reclama). */
  contraId: string;
  contraNome: string;
  categoria: CategoriaProblema;
  descricao: string;
  status: StatusProblema;
  criadoEm?: Timestamp;
  resposta?: string;
  analisadoEm?: Timestamp;
}

export const categoriaLabel: Record<CategoriaProblema, string> = {
  atraso: 'Atraso',
  nao_compareceu: 'Não compareceu',
  pet_ferido: 'Pet se machucou',
  pet_perdido: 'Pet fugiu ou se perdeu',
  pet_agressivo: 'Pet agressivo',
  tutor_ausente: 'Tutor ausente',
  endereco_errado: 'Endereço errado',
  comportamento: 'Comportamento inadequado',
  cobranca: 'Cobrança',
  outro: 'Outro',
};

/** Espelho das listas em firestore.rules (match /problemas). */
export const categoriasPara: Record<'tutor' | 'prestador', CategoriaProblema[]> = {
  tutor: ['atraso', 'nao_compareceu', 'pet_ferido', 'pet_perdido', 'comportamento', 'cobranca', 'outro'],
  prestador: ['pet_agressivo', 'tutor_ausente', 'endereco_errado', 'pet_ferido', 'comportamento', 'cobranca', 'outro'],
};

/** Pedem ação imediata além do relato. */
export const URGENTES: CategoriaProblema[] = ['pet_ferido', 'pet_perdido'];

export const statusProblemaLabel: Record<StatusProblema, string> = {
  aberto: 'Recebido',
  em_analise: 'Em análise',
  resolvido: 'Resolvido',
};

export const idProblema = (pedidoId: string, uid: string) => `${pedidoId}_${uid}`;

export const DESCRICAO_MIN = 10;
export const DESCRICAO_MAX = 1000;

export function watchMeuProblema(pedidoId: string, uid: string, cb: (p: Problema | null) => void) {
  return onSnapshot(
    doc(db, 'problemas', idProblema(pedidoId, uid)),
    (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as Problema) : null),
    () => cb(null),
  );
}

/** Os relatos que eu fiz, mais novos primeiro. */
export function watchMeusProblemas(uid: string, cb: (lista: Problema[]) => void) {
  return onSnapshot(
    query(collection(db, 'problemas'), where('autorId', '==', uid)),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Problema)
          .sort((a, b) => (b.criadoEm?.toMillis() ?? 0) - (a.criadoEm?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

/** Protocolo curto para citar no suporte: início do pedido + data do relato (ex.: K3F9QA-261104). */
export function protocolo(p: Pick<Problema, 'pedidoId' | 'criadoEm'>) {
  const d = p.criadoEm?.toDate();
  const data = d ? `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` : '';
  return `${p.pedidoId.slice(0, 6).toUpperCase()}${data ? `-${data}` : ''}`;
}

/** Admin: abertos e em análise, mais antigos primeiro. */
export function watchProblemasPendentes(cb: (lista: Problema[]) => void) {
  const q = query(collection(db, 'problemas'), where('status', 'in', ['aberto', 'em_analise']));
  return onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Problema)
          .sort((a, b) => (a.criadoEm?.toMillis() ?? 0) - (b.criadoEm?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

export function relatarProblema(pedido: Pedido, uid: string, categoria: CategoriaProblema, descricao: string) {
  const souTutor = uid === pedido.tutorId;
  return setDoc(doc(db, 'problemas', idProblema(pedido.id, uid)), {
    pedidoId: pedido.id,
    autorId: uid,
    autorNome: souTutor ? pedido.tutorNome : pedido.prestadorNome,
    papelAutor: souTutor ? 'tutor' : 'prestador',
    contraId: souTutor ? pedido.prestadorId : pedido.tutorId,
    contraNome: souTutor ? pedido.prestadorNome : pedido.tutorNome,
    categoria,
    descricao: descricao.trim(),
    status: 'aberto',
    criadoEm: serverTimestamp(),
  });
}

/** Admin muda o status; ao resolver, a resposta é obrigatória e o autor é avisado. */
export async function analisarProblema(p: Problema, status: 'em_analise' | 'resolvido', resposta: string) {
  await updateDoc(doc(db, 'problemas', p.id), {
    status,
    analisadoEm: serverTimestamp(),
    ...(resposta.trim() && { resposta: resposta.trim() }),
  });
  void notificar(p.autorId, 'problema', {
    titulo: status === 'resolvido' ? 'Seu relato foi resolvido' : 'Seu relato está em análise',
    corpo: resposta.trim() || `${categoriaLabel[p.categoria]}: nossa equipe está analisando.`,
    url: `/pedido/${p.pedidoId}`,
  });
}
