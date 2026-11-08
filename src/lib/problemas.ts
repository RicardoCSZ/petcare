import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import { notificar } from './notificacoes';
import type { Pedido } from './types';

/**
 * Relato de problema num pedido: problemas/{pedidoId}_{autorId} — um por pessoa por pedido.
 * Só o autor e os admins leem; só admins mudam o status e respondem.
 */

export type CategoriaProblema =
  // Tutor
  | 'seguranca'
  | 'maus_tratos'
  | 'negligencia'
  | 'procedimento'
  | 'furto'
  | 'nao_compareceu'
  | 'atraso'
  // Prestador
  | 'pet_em_risco'
  | 'agressao'
  | 'local_inseguro'
  | 'pet_agressivo'
  | 'fora_do_combinado'
  | 'nao_pagou'
  | 'tutor_ausente'
  | 'endereco_errado'
  // Os dois
  | 'pet_ferido'
  | 'pet_perdido'
  | 'assedio'
  | 'fraude'
  | 'outro'
  // Só em relatos antigos
  | 'comportamento'
  | 'cobranca';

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
  seguranca: 'Risco à saúde ou à segurança do pet',
  maus_tratos: 'Maus-tratos ou violência contra o pet',
  negligencia: 'Negligência ou abandono do serviço',
  procedimento: 'Remédio ou procedimento sem autorização',
  furto: 'Furto ou dano a bens',
  nao_compareceu: 'O prestador não compareceu',
  atraso: 'Atraso no horário combinado',
  pet_em_risco: 'O pet está em risco ou sofre maus-tratos na casa',
  agressao: 'Agressão física ou verbal contra mim',
  local_inseguro: 'Local inseguro ou sem condições para trabalhar',
  pet_agressivo: 'Pet agressivo sem aviso do tutor',
  fora_do_combinado: 'Pediram tarefas fora do combinado',
  nao_pagou: 'Não pagaram o combinado',
  tutor_ausente: 'Tutor ausente na hora de entregar ou buscar o pet',
  endereco_errado: 'Endereço errado',
  pet_ferido: 'O pet se machucou durante o serviço',
  pet_perdido: 'O pet fugiu ou se perdeu',
  assedio: 'Assédio, discriminação ou desrespeito',
  fraude: 'Fraude, cobrança indevida ou perfil falso',
  outro: 'Outro problema',
  comportamento: 'Comportamento inadequado',
  cobranca: 'Cobrança',
};

/** Espelho das listas em firestore.rules (match /problemas). */
export const categoriasPara: Record<'tutor' | 'prestador', CategoriaProblema[]> = {
  tutor: ['seguranca', 'maus_tratos', 'negligencia', 'pet_ferido', 'pet_perdido', 'procedimento', 'furto', 'nao_compareceu', 'atraso', 'assedio', 'fraude', 'outro'],
  prestador: ['pet_em_risco', 'agressao', 'local_inseguro', 'pet_ferido', 'pet_perdido', 'pet_agressivo', 'fora_do_combinado', 'nao_pagou', 'tutor_ausente', 'endereco_errado', 'assedio', 'fraude', 'outro'],
};

/** Graves: vão primeiro na fila da equipe. */
export const URGENTES: CategoriaProblema[] = ['seguranca', 'maus_tratos', 'negligencia', 'procedimento', 'furto', 'pet_em_risco', 'agressao', 'local_inseguro', 'pet_ferido', 'pet_perdido'];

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
