import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { LogoMarca } from '@/components/logo-marca';
import { Logo, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { isFirebaseConfigured } from '@/lib/firebase';

/** Abertura (como no CareLink) + porta de entrada: manda o usuário para onde o estado da conta exige. */
export default function Inicio() {
  const { user, perfil, loading } = useAuth();
  const [esperou, setEsperou] = useState(false);

  useEffect(() => {
    // Tempo de ver o logo pulsar algumas vezes.
    const t = setTimeout(() => setEsperou(true), 1800);
    return () => clearTimeout(t);
  }, []);

  if (!isFirebaseConfigured) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: cores.fundo }}>
        <Logo tamanho={48} />
        <Texto negrito>Firebase não configurado</Texto>
        <Texto suave>Preencha o .env.local com as chaves EXPO_PUBLIC_FIREBASE_* e reinicie o servidor.</Texto>
      </View>
    );
  }

  if (!loading && esperou) {
    let destino: Href;
    if (!user) destino = '/login';
    else if (!perfil?.papel) destino = '/papel';
    else if (perfil.papel === 'petshop') destino = '/loja';
    else if (!perfil.onboarded) destino = '/meus-dados';
    else if (!perfil.apresentacaoVista) destino = '/boas-vindas';
    else destino = perfil.papel === 'tutor' ? '/tutor' : '/prestador';
    return <Redirect href={destino} />;
  }

  return (
    <LinearGradient colors={['#FAF4EE', '#FFFFFF', '#F3E7DA']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <LogoMarca tamanho={150} />
      <Text style={{ fontSize: 40, fontWeight: '800', color: cores.primaria, marginTop: 28, letterSpacing: -0.5 }}>PetCare</Text>
      <Text style={{ fontSize: 16, color: cores.textoSuave, textAlign: 'center', marginTop: 12, lineHeight: 24 }}>
        Cuidado e carinho para{'\n'}quem é da família.
      </Text>
    </LinearGradient>
  );
}
