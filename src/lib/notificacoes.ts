import type { Ionicons } from '@expo/vector-icons';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';

import { auth, db } from './firebase';
import { enviarPush, type Aviso } from './push';

/**
 * Central de notificações: notificacoes/{id}, uma por aviso, com o mesmo texto do push.
 * Quem gera o evento grava (as regras exigem que as duas pessoas sejam partes do pedido ou da
 * conversa, ou que quem grava seja admin); só o destinatário lê, marca como lida ou apaga.
 * Mensagens do chat ocupam um documento só por conversa (msg_{conversa}_{destinatário}),
 * reescrito a cada mensagem, para não lotar a lista.
 */

export type TipoNotificacao =
  | 'novo_pedido'
  | 'status'
  | 'cancelado'
  | 'mensagem'
  | 'foto'
  | 'checkin'
  | 'diario'
  | 'avaliacao'
  | 'documento'
  | 'problema'
  | 'pagamento'
  | 'suporte';

type NomeIcone = keyof typeof Ionicons.glyphMap;

export const VISUAL_NOTIFICACAO: Record<TipoNotificacao, { icone: NomeIcone; cor: string; fundo: string }> = {
  novo_pedido: { icone: 'paw', cor: '#8B5A2B', fundo: '#F5ECE2' },
  status: { icone: 'walk', cor: '#2F6FDB', fundo: '#E6EEFB' },
  cancelado: { icone: 'close-circle', cor: '#E5484D', fundo: '#FDECEC' },
  mensagem: { icone: 'chatbubble-ellipses', cor: '#7C4DDB', fundo: '#F0EAFC' },
  foto: { icone: 'camera', cor: '#0284C7', fundo: '#E0F2FE' },
  checkin: { icone: 'location', cor: '#8B5A2B', fundo: '#F5ECE2' },
  diario: { icone: 'clipboard', cor: '#E8890C', fundo: '#FDF1E0' },
  avaliacao: { icone: 'star', cor: '#E8A30C', fundo: '#FDF5E0' },
  documento: { icone: 'shield-checkmark', cor: '#8B5A2B', fundo: '#F5ECE2' },
  problema: { icone: 'flag', cor: '#E5484D', fundo: '#FDECEC' },
  pagamento: { icone: 'wallet', cor: '#8B5A2B', fundo: '#F5ECE2' },
  suporte: { icone: 'help-buoy', cor: '#2F6FDB', fundo: '#E6EEFB' },
};

export interface Notificacao {
  id: string;
  paraUid: string;
  deUid: string;
  tipo: TipoNotificacao;
  titulo: string;
  corpo: string;
  url: string;
  lida: boolean;
  pedidoId?: string;
  conversaId?: string;
  agendamentoId?: string;
  criadoEm?: Timestamp;
}

/** Ligação que autoriza a gravação (regras): pedido, conversa, agendamento na loja ou nenhuma (admin). */
export type Ref = { pedidoId: string } | { conversaId: string } | { agendamentoId: string } | Record<string, never>;

/** Espelho dos limites em firestore.rules. */
const corta = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/**
 * Salva na central de quem recebe e manda o push. Nunca lança erro: o evento já foi salvo;
 * a notificação é só um aviso.
 */
/** `familia`: aviso de cuidado para o tutor, que também vai por push aos co-tutores dele (src/lib/familia.ts). */
export async function notificar(paraUid: string, tipo: TipoNotificacao, aviso: Aviso, ref: Ref = {}, { familia = false } = {}) {
  const deUid = auth.currentUser?.uid;
  if (deUid && deUid !== paraUid) {
    const dados = {
      paraUid,
      deUid,
      tipo,
      titulo: corta(aviso.titulo, 80),
      corpo: corta(aviso.corpo, 300),
      url: corta(aviso.url ?? '/', 100),
      lida: false,
      criadoEm: serverTimestamp(),
      ...ref,
    };
    try {
      if ('conversaId' in ref && tipo === 'mensagem') await setDoc(doc(db, 'notificacoes', `msg_${ref.conversaId}_${paraUid}`), dados);
      else await addDoc(collection(db, 'notificacoes'), dados);
    } catch (e) {
      console.warn('[notificacoes] não salva', e);
    }
  }
  await enviarPush(paraUid, aviso, { familia });
}

/** As 60 mais recentes. */
export function watchNotificacoes(uid: string, cb: (lista: Notificacao[]) => void) {
  const q = query(collection(db, 'notificacoes'), where('paraUid', '==', uid), orderBy('criadoEm', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Notificacao)),
    () => cb([]),
  );
}

/** Quantas não lidas (badge do sino). */
export function watchNaoLidas(uid: string, cb: (n: number) => void) {
  const q = query(collection(db, 'notificacoes'), where('paraUid', '==', uid), where('lida', '==', false));
  return onSnapshot(
    q,
    (snap) => cb(snap.size),
    () => cb(0),
  );
}

export const marcarLida = (id: string) => updateDoc(doc(db, 'notificacoes', id), { lida: true });

export async function marcarTodasLidas(lista: Notificacao[]) {
  const pendentes = lista.filter((n) => !n.lida);
  // Batches de até 500 escritas.
  for (let i = 0; i < pendentes.length; i += 400) {
    const b = writeBatch(db);
    pendentes.slice(i, i + 400).forEach((n) => b.update(doc(db, 'notificacoes', n.id), { lida: true }));
    await b.commit();
  }
}
