import { Ionicons } from '@expo/vector-icons';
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
 * Marca do PetCare: selo verde em degradê com a pata branca e um coração vermelho no meio da
 * almofada, que pulsa como um coração (com um anel se abrindo a cada batida).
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
        colors={['#2BA36F', cores.primaria, '#15603F']}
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
        <View style={{ width: S * 0.62, height: S * 0.62 }}>
          <Ionicons name="paw" size={S * 0.62} color="#fff" />
          {/* Coração no centro da almofada maior da pata. */}
          <Animated.View
            style={{ position: 'absolute', left: 0, right: 0, top: S * 0.62 * 0.6, alignItems: 'center', transform: [{ scale: escala }] }}>
            <Ionicons name="heart" size={S * 0.2} color="#E5484D" />
          </Animated.View>
        </View>
      </LinearGradient>
    </View>
  );
}
