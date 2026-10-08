// Shared setup for the Node scripts: reads .env.local and connects with the public client SDK,
// so every write goes through firestore.rules exactly like the app does.
//
// Each account gets its own Firebase app instance: switching users on a single instance
// (signOut → signIn) races, and Firestore may still send the previous user's token.

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, getDoc, getFirestore } from 'firebase/firestore';

const ENV_FILE = new URL('../.env.local', import.meta.url);

export const env = Object.fromEntries(
  (existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : '')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);

if (!env.EXPO_PUBLIC_FIREBASE_API_KEY) {
  console.error('Faltando .env.local com as chaves EXPO_PUBLIC_FIREBASE_* (veja .env.example).');
  process.exit(1);
}

export function seedPassword({ create = false } = {}) {
  if (env.SEED_PASSWORD) return env.SEED_PASSWORD;
  if (!create) {
    console.error('SEED_PASSWORD ausente no .env.local — rode `npm run seed` primeiro.');
    process.exit(1);
  }
  env.SEED_PASSWORD = randomBytes(9).toString('base64url');
  appendFileSync(ENV_FILE, `\n# Senha de todas as contas demo (scripts/seed.mjs)\nSEED_PASSWORD=${env.SEED_PASSWORD}\n`);
  console.log('SEED_PASSWORD gerada no .env.local');
  return env.SEED_PASSWORD;
}

const config = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

/** Domínio reservado (.example): e-mails das contas demo nunca são entregues a ninguém. */
export const demo = (nome) => `${nome}@demo.petapp.example`;

const sessoes = new Map();

/**
 * Sessão de uma conta demo: { uid, db }. Com `nome`, cria a conta se ainda não existir.
 * Reaproveita a mesma instância nas chamadas seguintes.
 */
export async function sessao(email, { nome } = {}) {
  if (sessoes.has(email)) return sessoes.get(email);
  const app = initializeApp(config, email);
  const auth = getAuth(app);
  let user;
  try {
    user = (await signInWithEmailAndPassword(auth, email, env.SEED_PASSWORD)).user;
  } catch (e) {
    if (!nome || !['auth/invalid-credential', 'auth/user-not-found'].includes(e.code)) throw e;
    user = (await createUserWithEmailAndPassword(auth, email, env.SEED_PASSWORD)).user;
    await updateProfile(user, { displayName: nome });
  }
  await auth.authStateReady();
  const db = getFirestore(app);
  // The first Firestore requests can leave before the SDK picks up the new token; wait until a
  // read that the rules allow to any signed-in user (own profile) stops being denied.
  for (let i = 0; ; i++) {
    try {
      await getDoc(doc(db, 'users', user.uid));
      break;
    } catch (e) {
      if (e.code !== 'permission-denied' || i >= 20) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  const s = { uid: user.uid, db };
  sessoes.set(email, s);
  return s;
}
