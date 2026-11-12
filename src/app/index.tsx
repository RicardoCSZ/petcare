import { useEventListener } from 'expo';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Logo, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { isFirebaseConfigured } from '@/lib/firebase';

const ABERTURA = require('../../assets/videos/abertura.mp4');
// Bege claro do app (cores.primariaClara) e o mesmo transparente, para os degradês.
const BEGE = '#F5ECE2';
const BEGE_0 = 'rgba(245,236,226,0)';

/** Abertura (como no CareLink) + porta de entrada: manda o usuário para onde o estado da conta exige. */
export default function Inicio() {
  const { user, perfil, loading } = useAuth();
  const [esperou, setEsperou] = useState(false);
  // Animação de abertura: o cachorro e o gato se encontram no coração (8 s, sem som). Toque pula.
  const player = useVideoPlayer(ABERTURA, (p) => {
    p.loop = false;
    p.muted = true;
    p.play();
  });
  useEventListener(player, 'playToEnd', () => setEsperou(true));
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') setEsperou(true);
  });

  useEffect(() => {
    // Na web o play() da criação do player vem antes do vídeo estar na tela: toca de novo ao montar.
    player.play();
    // Rede de segurança: se o vídeo não tocar (ex.: navegador bloqueou), segue mesmo assim.
    const t = setTimeout(() => setEsperou(true), 10_000);
    return () => clearTimeout(t);
  }, [player]);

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
    <Pressable
      onPress={() => setEsperou(true)}
      accessibilityRole="button"
      accessibilityLabel="Pular a abertura"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BEGE, paddingVertical: 32 }}>
      <View style={{ width: '100%', aspectRatio: 16 / 9 }}>
        <VideoView player={player} nativeControls={false} contentFit="contain" playsInline style={{ width: '100%', height: '100%' }} />
        {/* O vídeo tem fundo branco: degradês do bege da tela nas quatro bordas misturam o vídeo com o fundo. */}
        <LinearGradient pointerEvents="none" colors={[BEGE, BEGE_0]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '22%' }} />
        <LinearGradient pointerEvents="none" colors={[BEGE_0, BEGE]} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '14%' }} />
        <LinearGradient
          pointerEvents="none"
          colors={[BEGE, BEGE_0]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '8%' }}
        />
        <LinearGradient
          pointerEvents="none"
          colors={[BEGE_0, BEGE]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '8%' }}
        />
      </View>
      <Text style={{ fontSize: 40, fontWeight: '800', color: cores.primaria, marginTop: 20, letterSpacing: -0.5 }}>PetCare</Text>
      <Text style={{ fontSize: 16, color: cores.textoSuave, textAlign: 'center', marginTop: 12, lineHeight: 24 }}>
        Cuidado e carinho para{'\n'}quem é da família.
      </Text>
      <Text style={{ position: 'absolute', bottom: 32, fontSize: 12, color: cores.textoSuave }}>Toque para pular</Text>
    </Pressable>
  );
}
