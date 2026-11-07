import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

import { cores } from './ui';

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
      escala: batida.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }),
      anel: batida.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }),
      anelOpacidade: batida.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.45, 0] }),
    }),
    [batida],
  );
}

/**
 * Marca do PetCare: selo marrom em degradê com o cachorro e o gato de costas, os rabos formando
 * um coração vermelho que pulsa (com um anel se abrindo a cada batida). O desenho vem de
 * assets/images/marca.svg (npm run icone gera o PNG); o coração fica atrás dele, então os rabos
 * e os corpos fazem o contorno.
 */
export function LogoMarca({ tamanho = 72, animado = true }: { tamanho?: number; animado?: boolean }) {
  const { escala, anel, anelOpacidade } = useBatida(animado);
  const S = tamanho;
  return (
    <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel="PetCare">
      <Animated.View
        style={{
          position: 'absolute',
          width: S,
          height: S,
          borderRadius: S * 0.3,
          backgroundColor: cores.primaria,
          opacity: anelOpacidade,
          transform: [{ scale: anel }],
        }}
      />
      <LinearGradient
        colors={['#A9713D', cores.primaria, '#5E3A1B']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{
          width: S,
          height: S,
          borderRadius: S * 0.3,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: cores.primaria,
          shadowOpacity: 0.35,
          shadowRadius: S * 0.15,
          shadowOffset: { width: 0, height: S * 0.06 },
          elevation: 6,
        }}>
        <View style={{ width: S * 0.95, height: S * 0.95, alignItems: 'center' }}>
          <Animated.View style={{ position: 'absolute', top: S * 0.95 * 0.355, transform: [{ scale: escala }] }}>
            <Ionicons name="heart" size={S * 0.95 * 0.27} color="#E5484D" />
          </Animated.View>
          <Image source={require('../../assets/images/marca-logo.png')} style={{ width: '100%', height: '100%' }} contentFit="contain" />
        </View>
      </LinearGradient>
    </View>
  );
}
