import { collection, doc, getDoc, getDocs, limit, onSnapshot, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';

import { db } from './firebase';
import { enviarPush } from './push';
import type { Perfil } from './types';

/**
 * Indique e ganhe (como no CareLink). Cada usuário tem um código (codigosIndicacao/{codigo}); quem
 * acabou de criar a conta digita o código de alguém em até PRAZO_DIAS (indicacoes/{uidNovo}, uma por
 * pessoa). A indicação vale quando o prestador indicado ganha o selo de verificado ou o tutor
 * indicado conclui um serviço. Prêmio: a cada POR_DESTAQUE indicações válidas, o prestador que
 * indicou resgata DIAS_DESTAQUE dias no topo da busca. Tutor acumula (sem prêmio por enquanto).
 * As regras conferem tudo.
 */
export const PRAZO_DIAS = 7;
export const POR_DESTAQUE = 3;
export const DIAS_DESTAQUE = 30;
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface Indicacao {
  /** uid de quem foi indicado. */
  id: string;
  indicadorId: string;
  indicadorNome: string;
  indicadorPapel: string;
  indicadoNome: string;
  indicadoPapel: string;
  codigo: string;
  valida: boolean;
  pedidoValidante?: string;
  resgatada: boolean;
  criadoEm?: Timestamp;
}

const cache = new Map<string, string>();

/** Código deste usuário, criado no primeiro uso (começa pelo nome, ex.: MAR7K2). */
export async function meuCodigo(eu: Perfil): Promise<string> {
  const salvo = cache.get(eu.id);
  if (salvo) return salvo;
  const existente = await getDocs(query(collection(db, 'codigosIndicacao'), where('uid', '==', eu.id))).catch(() => null);
  if (existente?.docs.length) {
    cache.set(eu.id, existente.docs[0].id);
    return existente.docs[0].id;
  }
  const prefixo = eu.nome
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .replace(/[IO]/g, '')
    .slice(0, 3)
    .padEnd(3, 'X');
  for (let i = 0; i < 6; i++) {
    const codigo = prefixo + Array.from({ length: 3 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('');
    const ref = doc(db, 'codigosIndicacao', codigo);
    if ((await getDoc(ref)).exists()) continue;
    await setDoc(ref, { uid: eu.id, nome: eu.nome, papel: eu.papel });
    cache.set(eu.id, codigo);
    return codigo;
  }
  throw new Error('codigo-indicacao');
}

/** Ainda dá para usar um código: até PRAZO_DIAS depois do cadastro. */
export const podeUsarCodigo = (eu: Perfil, agora: number) => !!eu.criadoEm && agora - eu.criadoEm.toMillis() <= PRAZO_DIAS * 86_400_000;

export async function usarCodigo(eu: Perfil, digitado: string) {
  const codigo = digitado.trim().toUpperCase();
  const snap = await getDoc(doc(db, 'codigosIndicacao', codigo));
  if (!snap.exists()) throw Object.assign(new Error('invalido'), { code: 'indicacao/invalido' });
  const dono = snap.data() as { uid: string; nome: string; papel: string };
  if (dono.uid === eu.id) throw Object.assign(new Error('proprio'), { code: 'indicacao/proprio' });
  await setDoc(doc(db, 'indicacoes', eu.id), {
    indicadorId: dono.uid,
    indicadorNome: dono.nome,
    indicadorPapel: dono.papel,
    indicadoNome: eu.nome,
    indicadoPapel: eu.papel,
    codigo,
    valida: false,
    resgatada: false,
    criadoEm: serverTimestamp(),
  });
  return dono;
}

export function watchMinhaIndicacao(uid: string, cb: (i: Indicacao | null) => void) {
  return onSnapshot(
    doc(db, 'indicacoes', uid),
    (snap) => cb(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Indicacao, 'id'>) } : null),
    () => cb(null),
  );
}

export function watchMeusIndicados(uid: string, cb: (lista: Indicacao[]) => void) {
  return onSnapshot(
    query(collection(db, 'indicacoes'), where('indicadorId', '==', uid)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Indicacao, 'id'>) }))),
    () => cb([]),
  );
}

/** Ao abrir o app: marca a própria indicação como válida quando a condição já foi cumprida. */
export async function validarMinhaIndicacao(eu: Perfil) {
  const snap = await getDoc(doc(db, 'indicacoes', eu.id)).catch(() => null);
  if (!snap?.exists() || snap.data().valida) return;
  const i = snap.data() as Omit<Indicacao, 'id'>;
  if (eu.papel === 'prestador') {
    if (!eu.verificado) return;
    await updateDoc(snap.ref, { valida: true });
  } else if (eu.papel === 'tutor') {
    const feito = await getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', eu.id), where('status', '==', 'concluido'), limit(1)));
    if (feito.empty) return;
    await updateDoc(snap.ref, { valida: true, pedidoValidante: feito.docs[0].id });
  } else return;
  const premio = i.indicadorPapel === 'prestador' ? ` A cada ${POR_DESTAQUE} válidas, você ganha ${DIAS_DESTAQUE} dias de destaque na busca.` : '';
  void enviarPush(i.indicadorId, { titulo: 'Sua indicação valeu! 🎉', corpo: `${eu.nome.split(' ')[0]} começou a usar o Petrilha.${premio}`, url: '/indicacao' });
}

/** Indicações válidas que ainda não viraram destaque. */
export const paraResgatar = (lista: Indicacao[]) => lista.filter((i) => i.valida && !i.resgatada);

/** Prestador está em destaque agora. */
export const emDestaque = (p: Pick<Perfil, 'destaqueAte'>, agora: number) => (p.destaqueAte?.toMillis() ?? 0) > agora;

/** Troca POR_DESTAQUE indicações válidas por DIAS_DESTAQUE dias de destaque, a partir de hoje ou do fim do atual. */
export async function resgatarDestaque(eu: Perfil, indicacoes: Indicacao[]) {
  const usadas = indicacoes.slice(0, POR_DESTAQUE);
  const atual = eu.destaqueAte?.toMillis() ?? 0;
  // As regras aceitam até 31 dias a partir de hoje (ou do fim atual), o que cobre diferença de relógio.
  const ate = Timestamp.fromMillis(Math.max(atual, Date.now()) + DIAS_DESTAQUE * 86_400_000);
  const lote = writeBatch(db);
  lote.update(doc(db, 'users', eu.id), { destaqueAte: ate, indicacaoResgate: usadas.map((i) => i.id).join('|') });
  for (const i of usadas) lote.update(doc(db, 'indicacoes', i.id), { resgatada: true });
  await lote.commit();
  return ate;
}
