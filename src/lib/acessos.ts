import { collection, deleteDoc, doc, getDocs, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { auth, db } from './firebase';

/**
 * Quem viu a ficha do pet (como o registro de acesso a dados de saúde do CareLink):
 * acessosPet/{donoId}/registros/{quem_chave_dia}, um por pessoa, pedido (ou pet, no caso do
 * co-tutor) e dia, gravado pelo app de quem abriu a ficha (saúde, remédios, veterinário): o
 * prestador de um pedido desse tutor ou um co-tutor. As regras só aceitam registros no próprio
 * nome e com acesso de verdade; só o dono lê. Sem servidor, é o app que grava: mostra o uso
 * normal do app, não é garantia contra um app adulterado.
 */
export type PapelAcesso = 'prestador' | 'familia';

export interface AcessoPet {
  id: string;
  quemId: string;
  quemNome: string;
  papel: PapelAcesso;
  pedidoId: string | null;
  petId: string;
  petNome: string;
  dia: string;
  em?: Timestamp;
}

const gravados = new Set<string>();

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

/** Registra que o usuário logado abriu a ficha do pet de `donoId` (no máximo uma vez por dia). */
export function registrarAcesso(donoId: string, quemNome: string, pet: { id: string; nome: string }, pedidoId: string | null) {
  const quemId = auth.currentUser?.uid;
  if (!quemId || quemId === donoId) return;
  const dia = hoje();
  const id = `${quemId}_${pedidoId ?? `familia-${pet.id}`}_${dia}`;
  const chave = `${donoId}/${id}`;
  if (gravados.has(chave)) return;
  gravados.add(chave);
  // Segunda gravação no mesmo dia vira update, que as regras recusam: nada a fazer então.
  setDoc(doc(db, 'acessosPet', donoId, 'registros', id), {
    quemId,
    quemNome,
    papel: pedidoId ? 'prestador' : 'familia',
    pedidoId,
    petId: pet.id,
    petNome: pet.nome,
    dia,
    em: serverTimestamp(),
  }).catch(() => {});
}

export function watchAcessos(donoId: string, cb: (lista: AcessoPet[]) => void) {
  return onSnapshot(
    collection(db, 'acessosPet', donoId, 'registros'),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AcessoPet, 'id'>) }))
          .sort((a, z) => (z.em?.toMillis() ?? 0) - (a.em?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

/** Exclusão da conta: o registro do dono sai junto. */
export async function apagarAcessos(donoId: string) {
  const snap = await getDocs(collection(db, 'acessosPet', donoId, 'registros'));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}
