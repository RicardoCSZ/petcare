import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from './firebase';
import type { Perfil } from './types';

/**
 * Co-tutores (como a Família+ do CareLink, sem plano pago): o tutor convida familiares com um
 * código curto; quem entra acompanha os pets e os pedidos dele só para ler (pedido, diário, fotos,
 * check-in, GPS) e recebe os avisos de cuidado no celular.
 * familias/{donoId}/membros/{uid}; users/{uid}.familiaDe = donoId (quem a pessoa acompanha).
 */
export const MAX_MEMBROS = 5;
const HORAS_CONVITE = 48;
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface MembroFamilia {
  id: string;
  nome: string;
  foto?: string | null;
  entrouEm?: Timestamp;
}

export interface ConviteFamilia {
  codigo: string;
  donoId: string;
  donoNome: string;
  expiraEm: Timestamp;
}

const novoCodigo = () => Array.from({ length: 6 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('');

/** Código de 48 h (tenta de novo na rara colisão, que as regras recusam por já existir). */
export async function criarConvite(dono: Perfil): Promise<ConviteFamilia> {
  for (let i = 0; i < 5; i++) {
    const codigo = novoCodigo();
    const expiraEm = Timestamp.fromMillis(Date.now() + HORAS_CONVITE * 3_600_000);
    try {
      await setDoc(doc(db, 'convitesFamilia', codigo), {
        donoId: dono.id,
        donoNome: dono.nome,
        criadoEm: serverTimestamp(),
        expiraEm,
      });
      return { codigo, donoId: dono.id, donoNome: dono.nome, expiraEm };
    } catch (e) {
      if (i === 4) throw e;
    }
  }
  throw new Error('convite');
}

export async function getConvite(codigo: string): Promise<ConviteFamilia | null> {
  const snap = await getDoc(doc(db, 'convitesFamilia', codigo.trim().toUpperCase()));
  if (!snap.exists()) return null;
  const c = {
    codigo: snap.id,
    ...(snap.data() as Omit<ConviteFamilia, 'codigo'>),
  };
  return c.expiraEm.toMillis() > Date.now() ? c : null;
}

export async function convitesAtivos(donoId: string) {
  const snap = await getDocs(query(collection(db, 'convitesFamilia'), where('donoId', '==', donoId)));
  return snap.docs
    .map((d) => ({
      codigo: d.id,
      ...(d.data() as Omit<ConviteFamilia, 'codigo'>),
    }))
    .filter((c) => c.expiraEm.toMillis() > Date.now());
}

export const apagarConvite = (codigo: string) => deleteDoc(doc(db, 'convitesFamilia', codigo));

export function watchMembros(donoId: string, cb: (membros: MembroFamilia[]) => void) {
  return onSnapshot(
    collection(db, 'familias', donoId, 'membros'),
    (snap) =>
      cb(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MembroFamilia, 'id'>),
        })),
      ),
    () => cb([]),
  );
}

/** Entra na família do dono do convite (membro + familiaDe no mesmo lote). Sai antes da anterior, se havia. */
export async function entrarNaFamilia(eu: Perfil, convite: ConviteFamilia, token: string | null) {
  if (eu.familiaDe && eu.familiaDe !== convite.donoId) await sairDaFamilia(eu.id, eu.familiaDe);
  const lote = writeBatch(db);
  lote.set(doc(db, 'familias', convite.donoId, 'membros', eu.id), {
    nome: eu.nome,
    foto: eu.foto ?? null,
    codigo: convite.codigo,
    entrouEm: serverTimestamp(),
  });
  lote.update(doc(db, 'users', eu.id), { familiaDe: convite.donoId });
  await lote.commit();
  if (token) await compartilharToken(convite.donoId, eu.id, token).catch(() => {});
}

/** Deixa de acompanhar: tira os aparelhos dos avisos do dono, depois a participação. */
export async function sairDaFamilia(euId: string, donoId: string) {
  await updateDoc(doc(db, 'pushTokens', donoId), {
    [`familia.${euId}`]: deleteField(),
  }).catch(() => {});
  await deleteDoc(doc(db, 'familias', donoId, 'membros', euId)).catch(() => {});
  await updateDoc(doc(db, 'users', euId), { familiaDe: null });
}

/** O dono tira um familiar (e os aparelhos dele dos avisos). */
export async function removerMembro(donoId: string, membroId: string) {
  await updateDoc(doc(db, 'pushTokens', donoId), {
    [`familia.${membroId}`]: deleteField(),
  }).catch(() => {});
  await deleteDoc(doc(db, 'familias', donoId, 'membros', membroId));
}

/** O aparelho do co-tutor passa a receber os avisos de cuidado do dono (check-in, fotos, diário...). */
export async function compartilharToken(donoId: string, euId: string, token: string) {
  const ref = doc(db, 'pushTokens', donoId);
  const snap = await getDoc(ref).catch(() => null);
  const meus: string[] = snap?.data()?.familia?.[euId] ?? [];
  if (meus.includes(token)) return;
  await setDoc(ref, { familia: { [euId]: [...meus, token].slice(-5) } }, { merge: true });
}

/** Ao sair da conta neste aparelho: ele para de receber os avisos da família que acompanha. */
export async function tirarToken(donoId: string, euId: string, token: string) {
  const ref = doc(db, 'pushTokens', donoId);
  const snap = await getDoc(ref).catch(() => null);
  const meus: string[] = snap?.data()?.familia?.[euId] ?? [];
  if (!meus.includes(token)) return;
  await updateDoc(ref, {
    [`familia.${euId}`]: meus.filter((t) => t !== token),
  }).catch(() => {});
}

/** Exclusão da conta: sai da família que acompanha e desfaz a própria. */
export async function limparFamilia(uid: string, familiaDe?: string | null) {
  if (familiaDe) {
    await updateDoc(doc(db, 'pushTokens', familiaDe), {
      [`familia.${uid}`]: deleteField(),
    }).catch(() => {});
    await deleteDoc(doc(db, 'familias', familiaDe, 'membros', uid)).catch(() => {});
  }
  const membros = await getDocs(collection(db, 'familias', uid, 'membros')).catch(() => null);
  await Promise.all((membros?.docs ?? []).map((d) => deleteDoc(d.ref).catch(() => {})));
  const convites = await convitesAtivos(uid).catch(() => []);
  await Promise.all(convites.map((c) => apagarConvite(c.codigo).catch(() => {})));
}

/**
 * Família que este tutor acompanha: o dono, enquanto a participação existir. Some sozinha quando o
 * dono tira a pessoa (o familiaDe antigo fica, mas sem o documento de membro não vale nada).
 */
export function useFamiliaQueAcompanho(perfil: Perfil | null) {
  const donoId = perfil?.papel === 'tutor' ? (perfil.familiaDe ?? null) : null;
  const meuId = perfil?.id;
  // Cada valor leva o dono a que pertence: nunca mostra o de uma família anterior.
  const [membro, setMembro] = useState<{ donoId: string; ok: boolean } | null>(null);
  const [dono, setDono] = useState<{
    donoId: string;
    perfil: Perfil | null;
  } | null>(null);

  useEffect(() => {
    if (!donoId || !meuId) return;
    const pararMembro = onSnapshot(
      doc(db, 'familias', donoId, 'membros', meuId),
      (snap) => setMembro({ donoId, ok: snap.exists() }),
      () => setMembro({ donoId, ok: false }),
    );
    const pararDono = onSnapshot(
      doc(db, 'users', donoId),
      (snap) =>
        setDono({
          donoId,
          perfil: snap.exists() ? ({ id: snap.id, ...snap.data() } as Perfil) : null,
        }),
      () => setDono({ donoId, perfil: null }),
    );
    return () => {
      pararMembro();
      pararDono();
    };
  }, [donoId, meuId]);

  const acompanho = !!donoId && membro?.donoId === donoId && membro.ok;
  return {
    donoId: acompanho ? donoId : null,
    dono: acompanho && dono?.donoId === donoId ? dono.perfil : null,
  };
}
