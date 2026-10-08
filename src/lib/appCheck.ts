import { CustomProvider, initializeAppCheck } from 'firebase/app-check';
import type { FirebaseApp } from 'firebase/app';

/**
 * Firebase App Check no Android/iOS: o módulo nativo (@react-native-firebase/app-check) pede o
 * atestado ao Play Integrity / App Attest e o SDK JS (que o app usa para Firestore/Auth) recebe o
 * token por um CustomProvider. A versão web fica em appCheck.web.ts.
 *
 * Ligado por EXPO_PUBLIC_APPCHECK: "playIntegrity" (produção, app da Play Store) ou "debug"
 * (APK de teste, com EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN cadastrado no console). Sem a variável, ou no
 * Expo Go (sem o módulo nativo), não faz nada. Enquanto a "aplicação obrigatória" estiver desligada
 * no console do Firebase, um token ausente ou inválido não bloqueia nada — só aparece nas métricas.
 */

type ModuloAppCheck = typeof import('@react-native-firebase/app-check');
type ModuloApp = typeof import('@react-native-firebase/app');

/** Validade lida do próprio token (JWT); 30 min se não der para ler. */
function expiraEm(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') return payload.exp * 1000;
  } catch {
    // token em formato inesperado
  }
  return Date.now() + 30 * 60_000;
}

export function iniciarAppCheck(app: FirebaseApp) {
  const modo = process.env.EXPO_PUBLIC_APPCHECK;
  if (modo !== 'playIntegrity' && modo !== 'debug') return;

  let nativo: ModuloAppCheck;
  let nativoApp: ModuloApp;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nativo = require('@react-native-firebase/app-check') as ModuloAppCheck;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nativoApp = require('@react-native-firebase/app') as ModuloApp;
  } catch {
    return; // Expo Go: sem módulo nativo
  }

  const pronto = (async () => {
    const provider = new nativo.ReactNativeFirebaseAppCheckProvider();
    const debugToken = process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN;
    provider.configure({
      android: { provider: modo === 'debug' ? 'debug' : 'playIntegrity', debugToken },
      apple: { provider: modo === 'debug' ? 'debug' : 'appAttestWithDeviceCheckFallback', debugToken },
    });
    return nativo.initializeAppCheck(nativoApp.getApp(), { provider, isTokenAutoRefreshEnabled: true });
  })();

  try {
    initializeAppCheck(app, {
      provider: new CustomProvider({
        getToken: async () => {
          const { token } = await nativo.getToken(await pronto, false);
          return { token, expireTimeMillis: expiraEm(token) };
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // já iniciado (fast refresh)
  }
}
