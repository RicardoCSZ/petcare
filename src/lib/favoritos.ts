import { arrayRemove, arrayUnion, doc, onSnapshot, setDoc } from 'firebase/firestore';

import { db } from './firebase';

/**
 * Prestadores favoritos do tutor: favoritos/{uid} = { ids: [...] }.
 * Privado (só o dono lê) — diferente do CareLink, que guardava no perfil público.
 */

export const MAX_FAVORITOS = 100;

export function watchFavoritos(uid: string, cb: (ids: string[]) => void) {
  return onSnapshot(
    doc(db, 'favoritos', uid),
    (snap) => cb((snap.data()?.ids as string[] | undefined) ?? []),
    () => cb([]),
  );
}

export function alternarFavorito(uid: string, prestadorId: string, favorito: boolean) {
  return setDoc(doc(db, 'favoritos', uid), { ids: favorito ? arrayRemove(prestadorId) : arrayUnion(prestadorId) }, { merge: true });
}
