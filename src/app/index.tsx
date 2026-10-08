import { Redirect, type Href } from 'expo-router';
import { View } from 'react-native';

import { Carregando, Logo, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { isFirebaseConfigured } from '@/lib/firebase';

/** Porta de entrada: manda o usuário para onde o estado da conta exige. */
export default function Inicio() {
  const { user, perfil, loading } = useAuth();

  if (!isFirebaseConfigured) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: cores.fundo }}>
        <Logo tamanho={48} />
        <Texto negrito>Firebase não configurado</Texto>
        <Texto suave>Preencha o .env.local com as chaves EXPO_PUBLIC_FIREBASE_* e reinicie o servidor.</Texto>
      </View>
    );
  }

  if (loading) return <Carregando />;

  let destino: Href;
  if (!user) destino = '/boas-vindas';
  else if (!perfil?.papel) destino = '/papel';
  else if (!perfil.onboarded) destino = '/meus-dados';
  else destino = perfil.papel === 'tutor' ? '/tutor' : '/prestador';
  return <Redirect href={destino} />;
}
