import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { db } from './firebase';

/**
 * Presença: com o app aberto, o aparelho grava online/{uid} a cada minuto ({ ativo, vistoEm }).
 * Os outros veem "online" se ativo e visto há pouco (o app pode fechar sem avisar).
 * Quem desliga "Mostrar quando estou online" apaga o documento e para de gravar.
 * Espelho de firestore.rules (match /online).
 */

export const BATIDA_MS = 60_000;
/** Sem batida há mais que isto: deixa de aparecer online. */
export const JANELA_MS = 150_000;
const CHAVE = 'petcare.mostrarOnline';

export interface Presenca {
  ativo: boolean;
  vistoEm?: Timestamp;
}

// ---------- Preferência (por aparelho) ----------

let mostrar = true;
const ouvintes = new Set<() => void>();
void AsyncStorage.getItem(CHAVE)
  .then((v) => {
    if (v === '0') {
      mostrar = false;
      ouvintes.forEach((f) => f());
    }
  })
  .catch(() => {});

export function useMostrarOnline() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => mostrar,
  );
}

export async function definirMostrarOnline(uid: string, valor: boolean) {
  mostrar = valor;
  ouvintes.forEach((f) => f());
  await AsyncStorage.setItem(CHAVE, valor ? '1' : '0').catch(() => {});
  if (!valor) await deleteDoc(doc(db, 'online', uid)).catch(() => {});
}

// ---------- Gravar a minha presença ----------

export function marcarPresenca(uid: string, ativo: boolean) {
  return setDoc(doc(db, 'online', uid), { ativo, vistoEm: serverTimestamp() }).catch(() => {});
}

// ---------- Ver a dos outros ----------

export function watchPresenca(uid: string, cb: (p: Presenca | null) => void) {
  return onSnapshot(
    doc(db, 'online', uid),
    (s) => cb(s.exists() ? (s.data({ serverTimestamps: 'estimate' }) as Presenca) : null),
    () => cb(null),
  );
}

export const estaOnline = (p: Presenca | null | undefined, agora: number) => !!p?.ativo && !!p.vistoEm && agora - p.vistoEm.toMillis() < JANELA_MS;

/** True enquanto a pessoa está com o app aberto (reavalia a cada 30 s). */
export function useOnline(uid: string | null | undefined) {
  const [p, setP] = useState<Presenca | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!uid) return;
    const parar = watchPresenca(uid, (x) => {
      setP(x);
      setAgora(Date.now());
    });
    const i = setInterval(() => setAgora(Date.now()), 30_000);
    return () => {
      parar();
      clearInterval(i);
      setP(null);
    };
  }, [uid]);
  return uid ? estaOnline(p, agora) : false;
}
