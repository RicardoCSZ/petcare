import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Timestamp } from 'firebase/firestore';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * "Agendamento novo" do pet shop: o que foi criado depois da última vez que a loja abriu a agenda.
 * Guardado no aparelho (petcare.agendaVistaEm.{uid}); null = ainda carregando.
 */

const chave = (uid: string) => `petcare.agendaVistaEm.${uid}`;
const vistas = new Map<string, number>();
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

function carregar(uid: string) {
  if (vistas.has(uid)) return;
  vistas.set(uid, -1); // carregando
  void AsyncStorage.getItem(chave(uid))
    .then((v) => vistas.set(uid, v ? Number(v) : 0))
    .catch(() => vistas.set(uid, 0))
    .finally(avisar);
}

/** Quando a loja viu a agenda pela última vez (ms; 0 = nunca; null = carregando). */
export function useAgendaVistaEm(uid: string | undefined) {
  useEffect(() => {
    if (uid) carregar(uid);
  }, [uid]);
  const v = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => (uid ? (vistas.get(uid) ?? -1) : -1),
  );
  return v < 0 ? null : v;
}

export function marcarAgendaVista(uid: string) {
  const agora = Date.now();
  vistas.set(uid, agora);
  avisar();
  void AsyncStorage.setItem(chave(uid), String(agora)).catch(() => {});
}

/** Criado depois da última visita à agenda (antes de carregar, nada é novo). */
export const ehNovo = (criadoEm: Timestamp | undefined, vistaEm: number | null) => vistaEm != null && !!criadoEm && criadoEm.toMillis() > vistaEm;
