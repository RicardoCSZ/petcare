import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, type Auth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';

import { iniciarAppCheck } from './appCheck';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

// Sem chaves, getAuth lança auth/invalid-api-key no import e derruba o app (e o export web).
// O placeholder deixa o app subir até a tela "Firebase não configurado" (src/app/index.tsx).
const app = getApps().length
  ? getApp()
  : initializeApp(isFirebaseConfigured ? firebaseConfig : { ...firebaseConfig, apiKey: 'nao-configurado', projectId: 'nao-configurado' });

// App Check antes de Auth e Firestore (os pedidos já saem com o token). Desligado sem configuração.
if (isFirebaseConfigured) iniciarAppCheck(app);

function createAuth(): Auth {
  if (Platform.OS === 'web') return getAuth(app);
  // getReactNativePersistence only exists in the react-native build of firebase/auth,
  // so it is absent from the default type definitions.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getReactNativePersistence } = require('firebase/auth');
  try {
    return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // Already initialized (fast refresh).
    return getAuth(app);
  }
}

export const auth = createAuth();
export const db = getFirestore(app);
/** Cloud Functions na mesma região do Firestore (São Paulo): pagamentos. */
export const functions = getFunctions(app, 'southamerica-east1');

/**
 * Erro de um listener do Firestore sem dado alternativo: mantém o que já está na tela. Ao sair da
 * conta, os listeners abertos perdem a permissão, o que é esperado; com alguém logado, avisa.
 */
export function erroListener(e: Error) {
  if (auth.currentUser) console.warn('[firestore] listener', e.message);
}
