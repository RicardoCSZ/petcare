import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where, writeBatch, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import { notificar } from './notificacoes';
import type { Perfil } from './types';

/**
 * Fale com a gente (como no CareLink): suporte/{id} com a conversa em suporte/{id}/mensagens,
 * entre quem abriu e a equipe (admins). A equipe vê a fila no menu do perfil; quem abriu é
 * avisado (central + push) quando a equipe responde.
 */
export const MAX_ASSUNTO = 80;
export const MAX_MENSAGEM = 2000;
/** Prazo de resposta mostrado para quem abre. */
export const PRAZO_RESPOSTA = 'até 1 dia útil';

export type StatusChamado = 'aberto' | 'respondido' | 'encerrado';
export type AssuntoChamado = 'pedido' | 'pagamento' | 'conta' | 'prestador' | 'sugestao' | 'outro';

export const ASSUNTOS: { valor: AssuntoChamado; rotulo: string }[] = [
  { valor: 'pedido', rotulo: 'Um pedido' },
  { valor: 'pagamento', rotulo: 'Pagamento' },
  { valor: 'conta', rotulo: 'Minha conta' },
  { valor: 'prestador', rotulo: 'Ser prestador' },
  { valor: 'sugestao', rotulo: 'Sugestão' },
  { valor: 'outro', rotulo: 'Outro' },
];

export const STATUS_CHAMADO: Record<StatusChamado, { rotulo: string; cor: string; fundo: string }> = {
  aberto: { rotulo: 'Aguardando equipe', cor: '#E8890C', fundo: '#FDF1E0' },
  respondido: { rotulo: 'Respondido', cor: '#1E9E6A', fundo: '#E3F3EC' },
  encerrado: { rotulo: 'Encerrado', cor: '#6B7280', fundo: '#F1F3F5' },
};

export interface Chamado {
  id: string;
  uid: string;
  nome: string;
  papel: string;
  categoria: AssuntoChamado;
  assunto: string;
  status: StatusChamado;
  ultimaMensagem: string;
  ultimoDe: 'usuario' | 'equipe';
  criadoEm?: Timestamp;
  atualizadoEm?: Timestamp;
}

export interface MensagemChamado {
  id: string;
  de: 'usuario' | 'equipe';
  autorId: string;
  texto: string;
  criadoEm?: Timestamp;
}

const maisRecente = (a: Chamado, b: Chamado) => (b.atualizadoEm?.toMillis() ?? Date.now()) - (a.atualizadoEm?.toMillis() ?? Date.now());

export function watchMeusChamados(uid: string, cb: (lista: Chamado[]) => void) {
  return onSnapshot(
    query(collection(db, 'suporte'), where('uid', '==', uid)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Chamado).sort(maisRecente)),
    () => cb([]),
  );
}

/** Fila da equipe: abertos, os que esperam há mais tempo primeiro. */
export function watchChamadosAbertos(cb: (lista: Chamado[]) => void) {
  return onSnapshot(
    query(collection(db, 'suporte'), where('status', '==', 'aberto')),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Chamado)
          .sort((a, b) => (a.atualizadoEm?.toMillis() ?? 0) - (b.atualizadoEm?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

export function watchChamado(id: string, cb: (c: Chamado | null) => void) {
  return onSnapshot(
    doc(db, 'suporte', id),
    (s) => cb(s.exists() ? ({ id: s.id, ...s.data() } as Chamado) : null),
    () => cb(null),
  );
}

export function watchMensagensChamado(id: string, cb: (lista: MensagemChamado[]) => void) {
  return onSnapshot(
    query(collection(db, 'suporte', id, 'mensagens'), orderBy('criadoEm', 'asc')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as MensagemChamado)),
    () => cb([]),
  );
}

export async function abrirChamado(eu: Perfil, categoria: AssuntoChamado, assunto: string, texto: string) {
  const ref = doc(collection(db, 'suporte'));
  const b = writeBatch(db);
  b.set(ref, {
    uid: eu.id,
    nome: eu.nome,
    papel: eu.papel ?? 'tutor',
    categoria,
    assunto: assunto.trim().slice(0, MAX_ASSUNTO),
    status: 'aberto',
    ultimaMensagem: texto.trim().slice(0, 140),
    ultimoDe: 'usuario',
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });
  b.set(doc(collection(ref, 'mensagens')), { de: 'usuario', autorId: eu.id, texto: texto.trim().slice(0, MAX_MENSAGEM), criadoEm: serverTimestamp() });
  await b.commit();
  return ref.id;
}

/** Mensagem na conversa: a do usuário reabre o chamado; a da equipe marca respondido e avisa. */
export async function responderChamado(c: Chamado, autorId: string, de: 'usuario' | 'equipe', texto: string) {
  const t = texto.trim().slice(0, MAX_MENSAGEM);
  await addDoc(collection(db, 'suporte', c.id, 'mensagens'), { de, autorId, texto: t, criadoEm: serverTimestamp() });
  await updateDoc(doc(db, 'suporte', c.id), {
    status: de === 'equipe' ? 'respondido' : 'aberto',
    ultimaMensagem: t.slice(0, 140),
    ultimoDe: de,
    atualizadoEm: serverTimestamp(),
  });
  if (de === 'equipe') void notificar(c.uid, 'suporte', { titulo: 'Suporte Petrilha respondeu', corpo: t.slice(0, 160), url: `/suporte/${c.id}` });
}

export const encerrarChamado = (id: string) => updateDoc(doc(db, 'suporte', id), { status: 'encerrado', atualizadoEm: serverTimestamp() });
