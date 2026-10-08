import { GoogleAuthProvider, reauthenticateWithCredential, signInWithCredential, type User } from 'firebase/auth';

import { auth } from './firebase';

/**
 * Login Google nativo (Android/iOS); a versão web fica em googleAuth.web.ts.
 *
 * O módulo nativo só existe em development/preview builds (EAS), não no Expo Go: por isso é
 * carregado sob demanda, e no Expo Go o botão explica em vez de derrubar o app.
 * Precisa de EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (OAuth "Web client" do projeto Firebase) e do
 * SHA-1 da chave de assinatura cadastrado no app Android do Firebase.
 */

export type ResultadoGoogle = 'ok' | 'cancelado' | 'redirecionando';

type GoogleSigninModulo = typeof import('@react-native-google-signin/google-signin');

let modulo: GoogleSigninModulo | null | undefined;

function carregar(): GoogleSigninModulo | null {
  if (modulo !== undefined) return modulo;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('@react-native-google-signin/google-signin') as GoogleSigninModulo;
    modulo.GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
  } catch {
    modulo = null;
  }
  return modulo;
}

export async function entrarComGoogle(): Promise<ResultadoGoogle> {
  const m = carregar();
  if (!m || !process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) {
    throw Object.assign(new Error('google indisponível'), { code: 'google/indisponivel' });
  }
  await m.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  try {
    const r = await m.GoogleSignin.signIn();
    if (!m.isSuccessResponse(r)) return 'cancelado';
    if (!r.data.idToken) throw Object.assign(new Error('sem id token'), { code: 'google/sem-token' });
    await signInWithCredential(auth, GoogleAuthProvider.credential(r.data.idToken));
    return 'ok';
  } catch (e) {
    if ((e as { code?: string }).code === m.statusCodes.SIGN_IN_CANCELLED) return 'cancelado';
    throw e;
  }
}

/** Confirma a identidade com o Google de novo (exigido antes de excluir a conta). */
export async function reautenticarGoogle(user: User): Promise<boolean> {
  const m = carregar();
  if (!m || !process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) {
    throw Object.assign(new Error('google indisponível'), { code: 'google/indisponivel' });
  }
  try {
    const r = await m.GoogleSignin.signIn();
    if (!m.isSuccessResponse(r)) return false;
    if (!r.data.idToken) throw Object.assign(new Error('sem id token'), { code: 'google/sem-token' });
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(r.data.idToken));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === m.statusCodes.SIGN_IN_CANCELLED) return false;
    throw e;
  }
}

/** Esquece a conta escolhida para o próximo login mostrar o seletor de contas de novo. */
export async function sairDoGoogle() {
  try {
    await carregar()?.GoogleSignin.signOut();
  } catch {
    // não entrou com Google
  }
}
