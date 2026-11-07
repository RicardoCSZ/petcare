import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { arrayRemove, arrayUnion, doc, getDoc, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';

import { db } from './firebase';

/**
 * Notificações push pela Expo Push API, enviadas direto do aparelho de quem faz a ação
 * (plano Spark: sem Cloud Functions), como no CareLink.
 *
 * Tokens em pushTokens/{uid}. As regras só deixam ler os tokens de alguém com quem você tem
 * conversa — e toda conversa nasce de um pedido —, ou se você é admin (aviso de documentos).
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const CANAL_ANDROID = 'default';

let tokenAtual: string | null = null;

export function configurarNotificacoes() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/** Pede permissão, pega o token Expo deste aparelho e guarda no usuário. */
export async function registrarPush(uid: string): Promise<string | null> {
  // Token só existe em Android/iOS de verdade (não na web nem em emulador sem Play Services).
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL_ANDROID, {
      name: 'Notificações',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#8B5A2B',
    });
  }

  const atual = await Notifications.getPermissionsAsync();
  const status = atual.granted ? atual.status : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('[push] Sem EAS projectId: rode `npx eas-cli init` para habilitar push.');
    return null;
  }

  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    tokenAtual = token;
    await setDoc(doc(db, 'pushTokens', uid), { tokens: arrayUnion(token) }, { merge: true });
    return token;
  } catch (e) {
    console.warn('[push] Falha ao obter token', e);
    return null;
  }
}

/** Token deste aparelho (depois de registrarPush), para os avisos da família que ele acompanha. */
export const tokenDoAparelho = () => tokenAtual;

/** Tira o token deste aparelho ao sair, para ele não receber pushes da conta. */
export async function desregistrarPush(uid: string) {
  if (!tokenAtual) return;
  try {
    await setDoc(doc(db, 'pushTokens', uid), { tokens: arrayRemove(tokenAtual) }, { merge: true });
  } catch {
    // melhor esforço: sem a conta o token não serve para nada
  }
  tokenAtual = null;
}

export interface Aviso {
  titulo: string;
  corpo: string;
  /** Rota aberta ao tocar na notificação. */
  url?: string;
}

/**
 * Push para todos os aparelhos de `paraUid`. Com `familia`, também para os co-tutores dele (avisos de
 * cuidado de um pedido). Não lança erro: o estado no app já foi salvo, o push é só um toque.
 */
export async function enviarPush(paraUid: string, aviso: Aviso, { familia = false } = {}) {
  try {
    const snap = await getDoc(doc(db, 'pushTokens', paraUid));
    const deFamilia: string[] = familia ? Object.values((snap.data()?.familia ?? {}) as Record<string, string[]>).flat() : [];
    const tokens: string[] = [...new Set([...(snap.data()?.tokens ?? []), ...deFamilia])];
    if (!tokens.length) return;

    const mensagens = tokens.map((to) => ({
      to,
      title: aviso.titulo,
      body: aviso.corpo.length > 180 ? aviso.corpo.slice(0, 177) + '...' : aviso.corpo,
      sound: 'default',
      channelId: CANAL_ANDROID,
      data: aviso.url ? { url: aviso.url } : {},
    }));

    if (Platform.OS === 'web') {
      // A Expo Push API não manda cabeçalhos CORS; um pedido "simples" text/plain ainda é
      // entregue e lido como JSON — só não dá para ler a resposta.
      await fetch(EXPO_PUSH_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(mensagens) });
    } else {
      await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(mensagens),
      });
    }
  } catch (e) {
    console.warn('[push] não enviada', e);
  }
}
