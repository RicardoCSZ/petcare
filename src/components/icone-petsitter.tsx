import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';

/**
 * Casa de frente com o cachorro na porta e um coração no telhado (cuidado em casa). Movimento leve:
 * o cachorro inclina a cabeça e o coração pulsa. Parado com "reduzir movimento" ligado.
 *
 * Coordenadas numa caixa de 40 × 34 unidades, escaladas para o tamanho pedido.
 */

const W = 40;
const H = 34;

export function IconePetSitterAnimado({ tamanho = 52, cor }: { tamanho?: number; cor: string }) {
  const cabeca = useRef(new Animated.Value(0.5)).current;
  const pulso = useRef(new Animated.Value(0)).current;
  const [parado, setParado] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setParado).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setParado);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (parado) {
      cabeca.setValue(0.5);
      pulso.setValue(0);
      return;
    }
    const vaiVolta = (v: Animated.Value, ms: number, pausa = 0) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.delay(pausa),
        ]),
      );
    const anims = [vaiVolta(cabeca, 700, 500), vaiVolta(pulso, 450, 350)];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [parado, cabeca, pulso]);

  const u = (tamanho * 0.74) / W;
  const parte = (x: number, y: number, w: number, h: number, extra?: ViewStyle): ViewStyle => ({
    position: 'absolute',
    left: x * u,
    top: y * u,
    width: w * u,
    height: h * u,
    backgroundColor: cor,
    ...extra,
  });

  return (
    <View
      accessible
      accessibilityLabel="Cachorro em casa com o pet sitter"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: W * u, height: H * u }}>
        {/* Chaminé, telhado (triângulo) e paredes */}
        <View style={parte(27, 4, 4, 7, { borderRadius: 0.6 * u })} />
        <View
          style={{
            position: 'absolute',
            left: 2 * u,
            top: 1 * u,
            width: 0,
            height: 0,
            borderLeftWidth: 18 * u,
            borderRightWidth: 18 * u,
            borderBottomWidth: 14 * u,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: cor,
          }}
        />
        <View style={parte(6, 14, 28, 18, { borderBottomLeftRadius: 1.5 * u, borderBottomRightRadius: 1.5 * u })} />

        {/* Porta aberta com o cachorro */}
        <View style={parte(12.5, 16.5, 15, 15.5, { backgroundColor: '#F0EAFC', borderTopLeftRadius: 7.5 * u, borderTopRightRadius: 7.5 * u, overflow: 'hidden' })}>
          <Animated.View
            style={{
              position: 'absolute',
              left: 0.8 * u,
              top: 2.2 * u,
              transformOrigin: 'bottom',
              transform: [{ rotate: cabeca.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '9deg'] }) }],
            }}>
            <MaterialCommunityIcons name="dog" size={13.4 * u} color={cor} />
          </Animated.View>
        </View>

        {/* Coração pulsando sobre o telhado */}
        <Animated.View
          style={{
            position: 'absolute',
            left: 16.2 * u,
            top: 5.6 * u,
            transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }],
          }}>
          <Ionicons name="heart" size={7.6 * u} color="#fff" />
        </Animated.View>
      </View>
    </View>
  );
}
