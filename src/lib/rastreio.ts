import * as Location from 'expo-location';
import { doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import { distanciaKm, type PontoGeo } from './geo';
import type { Pedido, StatusPedido } from './types';

/**
 * GPS ao vivo: durante o serviço, o aparelho do prestador grava a posição atual e o trajeto em
 * pedidos/{id}/rastro/atual; o tutor acompanha no mapa. Só com o app aberto na tela do pedido
 * (localização em segundo plano exigiria outra permissão e um módulo de tarefas).
 */

export interface Rastro {
  lat: number;
  lng: number;
  precisao: number | null;
  em?: Timestamp;
  /** Trajeto, do mais antigo ao mais novo (limitado a PONTOS_MAX). */
  pontos: PontoGeo[];
}

/** Espelho de firestore.rules (match /rastro). Transporte rastreia também a ida e a volta do pet shop. */
export const STATUS_RASTREADOS: StatusPedido[] = ['a_caminho', 'em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando'];
export const PONTOS_MAX = 400;

/** Hospedagem: só o trajeto de ida para buscar o pet (depois ele fica na casa do cuidador, que não é rastreada). */
export const rastreavel = (p: Pedido) => (p.tipo === 'petsitter' ? p.status === 'a_caminho' : STATUS_RASTREADOS.includes(p.status));

export function watchRastro(pedidoId: string, cb: (r: Rastro | null) => void) {
  return onSnapshot(
    doc(db, 'pedidos', pedidoId, 'rastro', 'atual'),
    (snap) => cb(snap.exists() ? (snap.data() as Rastro) : null),
    () => cb(null),
  );
}

/** Km percorridos somando os trechos do trajeto. */
export function kmPercorridos(pontos: PontoGeo[]) {
  let km = 0;
  for (let i = 1; i < pontos.length; i++) km += distanciaKm(pontos[i - 1], pontos[i]);
  return km;
}

const arredondar = (v: number) => Math.round(v * 1e5) / 1e5; // ~1 m

/**
 * Começa a enviar a posição (a cada ~15 s ou 20 m). Devolve a função que para.
 * `pontosIniciais` = trajeto já salvo (o prestador pode ter saído e voltado à tela).
 */
export async function iniciarRastreio(pedidoId: string, pontosIniciais: PontoGeo[], onErro: (motivo: 'permissao' | 'falha') => void) {
  const { granted } = await Location.requestForegroundPermissionsAsync().catch(() => ({ granted: false }));
  if (!granted) {
    onErro('permissao');
    return () => {};
  }
  const pontos = [...pontosIniciais];
  const ref = doc(db, 'pedidos', pedidoId, 'rastro', 'atual');
  try {
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 15_000, distanceInterval: 20 },
      (pos) => {
        const p = { lat: arredondar(pos.coords.latitude), lng: arredondar(pos.coords.longitude) };
        // Pontos ruins (GPS impreciso) atualizam a posição, mas não entram no trajeto.
        const bom = (pos.coords.accuracy ?? 0) <= 60;
        if (bom) pontos.push(p);
        if (pontos.length > PONTOS_MAX) pontos.splice(0, pontos.length - PONTOS_MAX);
        void setDoc(ref, { ...p, precisao: pos.coords.accuracy == null ? null : Math.round(pos.coords.accuracy), em: serverTimestamp(), pontos }).catch(() =>
          onErro('falha'),
        );
      },
    );
    return () => sub.remove();
  } catch {
    onErro('falha');
    return () => {};
  }
}
