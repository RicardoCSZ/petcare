import { collection, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp, type WriteBatch } from 'firebase/firestore';

import { db } from './firebase';
import { distanciaKm, formatarDistancia, localizarEndereco, posicaoAtual, type LocalServico } from './geo';
import { notificar } from './notificacoes';
import type { Pedido, PedidoPrivado } from './types';

/**
 * Check-in (chegou para buscar o pet) e check-out (devolveu o pet) no endereço do tutor:
 * pedidos/{id}/presenca/{checkin|checkout}. Guarda só a distância até o endereço, nunca a
 * posição do prestador. As regras exigem o check-in para sair de "a caminho" e o check-out para concluir.
 */

export type TipoPresenca = 'checkin' | 'checkout';

export interface Presenca {
  id: TipoPresenca;
  em?: Timestamp;
  /** Metros até o endereço; null quando o endereço não foi achado no mapa. */
  distanciaM: number | null;
  precisaoM: number | null;
}

/**
 * Folga para o erro do GPS e do mapa (número da casa costuma cair a algumas quadras);
 * com só o bairro localizado, bem mais. Acima do limite o prestador ainda pode confirmar
 * até `aproximada` (o tutor vê a distância). Espelho do teto em firestore.rules.
 */
export const DISTANCIA_MAX_M = { precisa: 500, aproximada: 2000 };

export function watchPresenca(pedidoId: string, cb: (p: Partial<Record<TipoPresenca, Presenca>>) => void) {
  return onSnapshot(
    collection(db, 'pedidos', pedidoId, 'presenca'),
    (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() } as Presenca]))),
    () => cb({}),
  );
}

export type Verificacao =
  | { ok: true; distanciaM: number | null; precisaoM: number | null }
  | { ok: false; motivo: 'permissao' }
  | { ok: false; motivo: 'longe'; distanciaM: number; precisaoM: number | null };

/** Lê a posição do aparelho (pedindo permissão) e compara com o endereço do pedido. */
export async function verificarPresenca(privado: PedidoPrivado | null, bairro: string): Promise<Verificacao> {
  const pos = await posicaoAtual();
  if (!pos) return { ok: false, motivo: 'permissao' };
  // Pedidos antigos não têm a coordenada: localiza na hora.
  const local: LocalServico | null = privado?.geo ?? (await localizarEndereco(privado?.endereco ?? '', bairro));
  // Endereço fora do mapa: registra sem distância em vez de travar o serviço.
  if (!local) return { ok: true, distanciaM: null, precisaoM: pos.precisao };
  const distanciaM = Math.round(distanciaKm(pos, local) * 1000);
  const limite = local.precisa ? DISTANCIA_MAX_M.precisa : DISTANCIA_MAX_M.aproximada;
  if (distanciaM - Math.min(pos.precisao ?? 0, 200) > limite) return { ok: false, motivo: 'longe', distanciaM, precisaoM: pos.precisao };
  return { ok: true, distanciaM, precisaoM: pos.precisao };
}

export const textoDistancia = (m: number | null | undefined) => (m == null ? 'local não verificado' : `a ${formatarDistancia(m)} do endereço`);

const dados = (v: { distanciaM: number | null; precisaoM: number | null }) => ({
  em: serverTimestamp(),
  distanciaM: v.distanciaM,
  precisaoM: v.precisaoM == null ? null : Math.round(v.precisaoM),
});

export async function fazerCheckIn(p: Pedido, v: { distanciaM: number | null; precisaoM: number | null }) {
  await setDoc(doc(db, 'pedidos', p.id, 'presenca', 'checkin'), dados(v));
  void notificar(
    p.tutorId,
    'checkin',
    { titulo: `${p.prestadorNome.split(' ')[0]} chegou 📍`, corpo: `Check-in para buscar ${p.pet.nome} (${textoDistancia(v.distanciaM)}).`, url: `/pedido/${p.id}` },
    { pedidoId: p.id },
    { familia: true },
  );
}

/** Vai no mesmo batch da conclusão (as regras exigem o check-out para concluir). */
export function checkOutNoBatch(batch: WriteBatch, p: Pedido, v: { distanciaM: number | null; precisaoM: number | null }) {
  batch.set(doc(db, 'pedidos', p.id, 'presenca', 'checkout'), dados(v));
}
