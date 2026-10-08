import { ReCaptchaEnterpriseProvider, initializeAppCheck } from 'firebase/app-check';
import type { FirebaseApp } from 'firebase/app';

/**
 * App Check na versão web: reCAPTCHA Enterprise, ligado só com EXPO_PUBLIC_RECAPTCHA_SITE_KEY
 * (chave criada no console do Google Cloud e cadastrada em App Check › Apps › app da Web).
 * Em desenvolvimento, EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN usa um token de depuração do console.
 */
export function iniciarAppCheck(app: FirebaseApp) {
  const chave = process.env.EXPO_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!chave) return;
  const debug = process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN;
  if (__DEV__ && debug) (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debug;
  try {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(chave), isTokenAutoRefreshEnabled: true });
  } catch {
    // já iniciado (fast refresh)
  }
}
