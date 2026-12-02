import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { watchContato, watchIsAdmin, watchPerfil } from '@/lib/api';
import { auth } from '@/lib/firebase';
import { sairDoGoogle } from '@/lib/googleAuth';
import { identificarUsuario } from '@/lib/monitoramento';
import { limparLembretes } from '@/lib/lembretes';
import { limparSaude } from '@/lib/saude';
import { tirarToken } from '@/lib/familia';
import { desregistrarPush, tokenDoAparelho } from '@/lib/push';
import type { Contato, Perfil } from '@/lib/types';

interface AuthState {
  user: User | null;
  perfil: Perfil | null;
  /** Dados privados do próprio usuário (contacts/{uid}). */
  contato: Contato | null;
  /** Tem documento em /admins (criado só pelo console do Firebase). */
  isAdmin: boolean;
  /** true até auth, perfil, contato e admin carregarem. */
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  perfil: null,
  contato: null,
  isAdmin: false,
  loading: true,
  logout: async () => {},
});

/** Valor de snapshot marcado com o uid, para nunca servir dados da conta anterior. */
type Snap<T> = { uid: string; value: T } | null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [perfil, setPerfil] = useState<Snap<Perfil | null>>(null);
  const [contato, setContato] = useState<Snap<Contato | null>>(null);
  const [admin, setAdmin] = useState<Snap<boolean>>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        identificarUsuario(u?.uid ?? null);
        setAuthReady(true);
      }),
    [],
  );

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const subs = [
      watchPerfil(uid, (value) => setPerfil({ uid, value })),
      watchContato(uid, (value) => setContato({ uid, value })),
      watchIsAdmin(uid, (value) => setAdmin({ uid, value })),
    ];
    return () => subs.forEach((u) => u());
  }, [user]);

  const atual = <T,>(s: Snap<T>) => (user && s?.uid === user.uid ? s : null);
  const ready = !user || (atual(perfil) && atual(contato) && atual(admin));

  return (
    <AuthContext.Provider
      value={{
        user,
        perfil: atual(perfil)?.value ?? null,
        contato: atual(contato)?.value ?? null,
        isAdmin: atual(admin)?.value ?? false,
        loading: !authReady || !ready,
        logout: async () => {
          const token = tokenDoAparelho();
          const familiaDe = atual(perfil)?.value?.familiaDe;
          if (user && token && familiaDe) await tirarToken(familiaDe, user.uid, token);
          if (user) await desregistrarPush(user.uid);
          await limparLembretes();
          await limparSaude();
          await signOut(auth);
          // Já sem conta neste render: senão o login (que manda quem está logado para "/")
          // ainda via o usuário antigo e devolvia para dentro do app.
          setUser(null);
          await sairDoGoogle();
        },
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
