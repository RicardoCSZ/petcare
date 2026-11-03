import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { nomesPets, servicoLabel } from './format';
import { CANAL_ANDROID } from './push';
import type { Pedido } from './types';

/**
 * Lembrete para o prestador (como no CareLink): notificação local 1 h antes de cada serviço
 * aceito, agendada neste celular (funciona com o app fechado, sem servidor). Ressincroniza a
 * cada mudança nos pedidos: cancelado ou já iniciado sai da agenda de lembretes.
 */
const PREFIXO = 'lembrete-';
const ANTES_MIN = 60;
/** Janela e limite (o iOS guarda no máximo 64 notificações agendadas por app). */
const DIAS_A_FRENTE = 21;
const MAX = 40;

const hhmm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function desejados(pedidos: Pedido[], agora = Date.now()) {
  return pedidos
    .filter((p) => p.status === 'aceito')
    .map((p) => ({ id: `${PREFIXO}${p.id}`, quando: new Date(p.agendadoPara.toMillis() - ANTES_MIN * 60_000), pedido: p }))
    .filter((x) => x.quando.getTime() > agora && x.quando.getTime() <= agora + DIAS_A_FRENTE * 86_400_000)
    .sort((a, b) => a.quando.getTime() - b.quando.getTime())
    .slice(0, MAX);
}

let fila: Promise<void> = Promise.resolve();

/** Deixa os lembretes agendados iguais aos pedidos aceitos. Nunca lança erro. */
export function sincronizarLembretes(pedidos: Pedido[]) {
  if (Platform.OS === 'web') return fila;
  // Em série: snapshots podem chegar um atrás do outro.
  fila = fila.then(async () => {
    try {
      const { granted } = await Notifications.getPermissionsAsync();
      if (!granted) return;
      const quero = desejados(pedidos);
      const ids = new Set(quero.map((q) => q.id));
      const agendados = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(PREFIXO));
      const tenho = new Set(agendados.map((n) => n.identifier));
      for (const n of agendados) if (!ids.has(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
      for (const q of quero) {
        if (tenho.has(q.id)) continue;
        const p = q.pedido;
        await Notifications.scheduleNotificationAsync({
          identifier: q.id,
          content: {
            title: 'Serviço em 1 hora 🐾',
            body: `${servicoLabel[p.tipo].titulo} com ${nomesPets(p)} · ${hhmm(p.agendadoPara.toDate())} · ${p.bairro}. Faça o check-in ao chegar.`,
            sound: 'default',
            data: { url: `/pedido/${p.id}` },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: q.quando, channelId: CANAL_ANDROID },
        });
      }
    } catch {
      // Melhor esforço: tenta de novo na próxima mudança dos pedidos.
    }
  });
  return fila;
}

/** Tira todos os lembretes deste celular (ao sair da conta). */
export async function limparLembretes() {
  if (Platform.OS === 'web') return;
  try {
    const agendados = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of agendados) if (n.identifier.startsWith(PREFIXO)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  } catch {
    // ignora
  }
}
