import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { useAuth } from '@/context/AuthContext';
import type { Papel } from '@/lib/types';

import { CabecalhoTela } from './cabecalho-tela';
import { Carregando, cores, type NomeIcone } from './ui';

export interface Aba {
  name: string;
  title: string;
  icone: NomeIcone;
  /** Ícone quando a aba está ativa (versão preenchida). */
  iconeAtivo: NomeIcone;
  header?: boolean;
}

/** Abas de um papel; qualquer outro estado de conta volta para a porta de entrada. */
export function TabsPapel({ papel, abas }: { papel: Papel; abas: Aba[] }) {
  const { user, perfil, loading } = useAuth();
  if (loading) return <Carregando />;
  if (!user || perfil?.papel !== papel || !perfil.onboarded) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: cores.primaria,
        tabBarInactiveTintColor: cores.textoSuave,
        tabBarLabelStyle: { fontWeight: '600' },
        // O menu inferior global (components/menu-inferior.tsx) substitui esta barra em todas as telas.
        tabBarStyle: { display: 'none' },
        // Mesmo cabeçalho verde das outras telas.
        header: ({ options }) => <CabecalhoTela titulo={typeof options.title === 'string' ? options.title : ''} />,
      }}>
      {abas.map((a) => (
        <Tabs.Screen
          key={a.name}
          name={a.name}
          options={{
            title: a.title,
            headerShown: a.header !== false,
            tabBarIcon: ({ color, focused, size }) => <Ionicons name={focused ? a.iconeAtivo : a.icone} color={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
