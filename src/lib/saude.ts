import * as Notifications from 'expo-notifications';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Platform } from 'react-native';

import { db, erroListener } from './firebase';
import { CANAL_ANDROID } from './push';

/**
 * Lembretes de saúde do pet (vacina, vermífugo, antipulgas, banho, consulta, remédio).
 * lembretesSaude/{id}: só o dono lê e escreve. O celular do tutor agenda notificações locais
 * (funcionam com o app fechado, sem servidor) e ressincroniza a cada mudança.
 */

export type TipoSaude = 'vacina' | 'vermifugo' | 'antipulgas' | 'banho' | 'consulta' | 'remedio' | 'outro';

export const TIPOS_SAUDE: Record<TipoSaude, { rotulo: string; icone: string; repetirDias: number | null }> = {
  vacina: { rotulo: 'Vacina', icone: 'medical-outline', repetirDias: 365 },
  vermifugo: { rotulo: 'Vermífugo', icone: 'flask-outline', repetirDias: 90 },
  antipulgas: { rotulo: 'Antipulgas', icone: 'bug-outline', repetirDias: 30 },
  banho: { rotulo: 'Banho', icone: 'water-outline', repetirDias: 15 },
  consulta: { rotulo: 'Consulta', icone: 'medkit-outline', repetirDias: 180 },
  remedio: { rotulo: 'Remédio', icone: 'bandage-outline', repetirDias: null },
  outro: { rotulo: 'Outro', icone: 'calendar-outline', repetirDias: null },
};

export interface LembreteSaude {
  id: string;
  donoId: string;
  petId: string;
  petNome: string;
  tipo: TipoSaude;
  titulo: string;
  proxima: Timestamp;
  /** Depois de feito, a próxima data anda tantos dias (null = uma vez só). */
  repetirDias: number | null;
  criadoEm?: Timestamp;
}

export function watchLembretesSaude(donoId: string, cb: (l: LembreteSaude[]) => void) {
  const q = query(collection(db, 'lembretesSaude'), where('donoId', '==', donoId));
  return onSnapshot(
    q,
    (snap) =>
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as LembreteSaude).sort((a, b) => a.proxima.toMillis() - b.proxima.toMillis())),
    erroListener,
  );
}

export function criarLembreteSaude(l: Omit<LembreteSaude, 'id' | 'criadoEm' | 'proxima'> & { proxima: Date }) {
  return addDoc(collection(db, 'lembretesSaude'), {
    ...l,
    titulo: l.titulo.trim().slice(0, 60),
    proxima: Timestamp.fromDate(l.proxima),
    criadoEm: serverTimestamp(),
  });
}

/** Marcou como feito: repete (próxima = hoje + intervalo) ou apaga. */
export async function concluirLembreteSaude(l: LembreteSaude) {
  if (!l.repetirDias) return deleteDoc(doc(db, 'lembretesSaude', l.id));
  const base = new Date();
  base.setHours(9, 0, 0, 0);
  base.setDate(base.getDate() + l.repetirDias);
  return updateDoc(doc(db, 'lembretesSaude', l.id), { proxima: Timestamp.fromDate(base) });
}

export const apagarLembreteSaude = (id: string) => deleteDoc(doc(db, 'lembretesSaude', id));

export function situacao(l: LembreteSaude, agora = Date.now()) {
  const dias = Math.round((l.proxima.toMillis() - agora) / 86_400_000);
  if (dias < 0) return { texto: `Atrasado há ${-dias} dia${dias === -1 ? '' : 's'}`, cor: '#EB5757' };
  if (dias === 0) return { texto: 'Hoje', cor: '#D97B2B' };
  if (dias <= 7) return { texto: `Em ${dias} dia${dias === 1 ? '' : 's'}`, cor: '#D97B2B' };
  return { texto: l.proxima.toDate().toLocaleDateString('pt-BR'), cor: '#828282' };
}

// ---------- Notificações locais ----------

const PREFIXO = 'saude-';
const MAX = 20;
let fila: Promise<void> = Promise.resolve();

/** Deixa as notificações agendadas iguais aos lembretes: no dia (9h) e, para vacina e consulta, 3 dias antes. */
export function sincronizarSaude(lista: LembreteSaude[]) {
  if (Platform.OS === 'web') return fila;
  fila = fila.then(async () => {
    try {
      const { granted } = await Notifications.getPermissionsAsync();
      if (!granted) return;
      const agora = Date.now();
      const quero: { id: string; quando: Date; titulo: string; corpo: string; url: string }[] = [];
      for (const l of lista) {
        const dia = l.proxima.toDate();
        const rotulo = TIPOS_SAUDE[l.tipo]?.rotulo ?? 'Lembrete';
        const url = l.tipo === 'banho' ? '/solicitar/petshop' : `/saude-pet/${l.petId}`;
        quero.push({ id: `${PREFIXO}${l.id}-dia-${dia.getTime()}`, quando: dia, titulo: `${rotulo} de ${l.petNome} hoje 🐾`, corpo: l.titulo, url });
        if (l.tipo === 'vacina' || l.tipo === 'consulta') {
          const antes = new Date(dia.getTime() - 3 * 86_400_000);
          quero.push({ id: `${PREFIXO}${l.id}-antes-${dia.getTime()}`, quando: antes, titulo: `${rotulo} de ${l.petNome} em 3 dias`, corpo: l.titulo, url });
        }
      }
      const futuros = quero.filter((q) => q.quando.getTime() > agora).sort((a, b) => a.quando.getTime() - b.quando.getTime()).slice(0, MAX);
      const ids = new Set(futuros.map((q) => q.id));
      const agendados = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(PREFIXO));
      const tenho = new Set(agendados.map((n) => n.identifier));
      for (const n of agendados) if (!ids.has(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
      for (const q of futuros) {
        if (tenho.has(q.id)) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: q.id,
          content: { title: q.titulo, body: q.corpo, sound: 'default', data: { url: q.url } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: q.quando, channelId: CANAL_ANDROID },
        });
      }
    } catch {
      // Melhor esforço: tenta de novo na próxima mudança.
    }
  });
  return fila;
}

export async function limparSaude() {
  if (Platform.OS === 'web') return;
  try {
    for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
      if (n.identifier.startsWith(PREFIXO)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  } catch {
    // ignora
  }
}
