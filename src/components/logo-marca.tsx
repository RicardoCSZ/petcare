import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

/** Duas batidas rápidas e uma pausa, como um coração (igual ao logo do CareLink). */
function useBatida(animado: boolean) {
  const [batida] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!animado) return;
    let loop: Animated.CompositeAnimation | null = null;
    let cancelado = false;
    // Respeita "reduzir movimento" do sistema.
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduzir) => {
        if (reduzir || cancelado) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(batida, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(batida, { toValue: 0, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            Animated.timing(batida, { toValue: 0.7, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(batida, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            Animated.delay(550),
          ]),
        );
        loop.start();
      });
    return () => {
      cancelado = true;
      loop?.stop();
    };
  }, [animado, batida]);
  return useMemo(
    () => ({
      escala: batida.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }),
    }),
    [batida],
  );
}

// Proporção da arte (assets/images/marca.png) e centro do coração nela, em %: origem da batida.
// Saem do scripts/gerar-icone.py quando a arte é importada.
const PROPORCAO = 1094 / 704;
const CENTRO_CORACAO = '53.2% 61.2%';

/**
 * Marca do Petrilha: cachorro e gato de frente um para o outro com o coração vermelho entre eles,
 * que pulsa como um coração. O coração é uma camada separada da arte, por cima dos bichos.
 */
export function LogoMarca({ tamanho = 72, animado = true }: { tamanho?: number; animado?: boolean }) {
  const { escala } = useBatida(animado);
  const camada = { position: 'absolute', width: '100%', height: '100%' } as const;
  return (
    <View style={{ width: tamanho * PROPORCAO, height: tamanho }} accessibilityRole="image" accessibilityLabel="Petrilha">
      <Image source={require('../../assets/images/marca-bichos.png')} style={camada} contentFit="contain" />
      <Animated.View style={[camada, { transformOrigin: CENTRO_CORACAO, transform: [{ scale: escala }] }]}>
        <Image source={require('../../assets/images/marca-coracao.png')} style={{ width: '100%', height: '100%' }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}
