import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signInWithRedirect, type User } from 'firebase/auth';

import { auth } from './firebase';

/** Login Google na web: pop-up, com redirecionamento quando o navegador bloqueia pop-ups. */

export type ResultadoGoogle = 'ok' | 'cancelado' | 'redirecionando';

const SEM_POPUP = ['auth/popup-blocked', 'auth/operation-not-supported-in-environment', 'auth/web-storage-unsupported'];

export async function entrarComGoogle(): Promise<ResultadoGoogle> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
    return 'ok';
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'cancelado';
    if (SEM_POPUP.includes(code)) {
      // A página vai ao Google e volta; o onAuthStateChanged pega o usuário.
      await signInWithRedirect(auth, provider);
      return 'redirecionando';
    }
    throw e;
  }
}

/** Confirma a identidade com o Google de novo (exigido antes de excluir a conta). */
export async function reautenticarGoogle(user: User): Promise<boolean> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await reauthenticateWithPopup(user, provider);
    return true;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return false;
    throw e;
  }
}

export async function sairDoGoogle() {
  // Na web o signOut do Firebase basta.
}
