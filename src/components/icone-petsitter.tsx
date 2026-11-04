import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';

/**
 * Casa de frente com o cachorro sentado na frente da porta e um coração no telhado (cuidado em casa).
 * Movimento leve: o cachorro inclina a cabeça e abana o rabo, e o coração pulsa. Parado com
 * "reduzir movimento" ligado.
 *
 * Coordenadas numa caixa de 40 × 34 unidades, escaladas para o tamanho pedido.
 */

const W = 40;
const H = 34;

// Cachorro caramelo: destaca do roxo da casa.
const CARAMELO = '#C27C3E';
const ESCURO = '#A2622B';
const CLARO = '#F6E2CC';
// Vermelho do coração da marca (logo).
const CORACAO = '#E5484D';

export function IconePetSitterAnimado({ tamanho = 52, cor }: { tamanho?: number; cor: string }) {
  const cabeca = useRef(new Animated.Value(0.5)).current;
  const pulso = useRef(new Animated.Value(0)).current;
  const rabo = useRef(new Animated.Value(0)).current;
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
      rabo.setValue(0.5);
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
    const anims = [vaiVolta(cabeca, 700, 500), vaiVolta(pulso, 450, 350), vaiVolta(rabo, 170)];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [parado, cabeca, pulso, rabo]);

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

        {/* Porta */}
        <View style={parte(13.5, 17, 13, 15, { backgroundColor: '#F0EAFC', borderTopLeftRadius: 6.5 * u, borderTopRightRadius: 6.5 * u })} />

        {/* Coração pulsando sobre o telhado */}
        <Animated.View
          style={{
            position: 'absolute',
            left: 16.2 * u,
            top: 5.6 * u,
            transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }],
          }}>
          <Ionicons name="heart" size={7.6 * u} color={CORACAO} />
        </Animated.View>

        {/* Cachorro sentado, de frente: rabo, corpo, peito, patas da frente e cabeça */}
        <Animated.View
          style={[
            parte(25.2, 26.5, 1.6, 5.5, { backgroundColor: CARAMELO, borderRadius: u }),
            { transformOrigin: 'bottom', transform: [{ rotate: rabo.interpolate({ inputRange: [0, 1], outputRange: ['15deg', '60deg'] }) }] },
          ]}
        />
        <View style={parte(14.6, 22.5, 10.8, 11, { backgroundColor: CARAMELO, borderTopLeftRadius: 4.5 * u, borderTopRightRadius: 4.5 * u, borderBottomLeftRadius: 3 * u, borderBottomRightRadius: 3 * u })} />
        <View style={parte(18, 23.5, 4, 6.5, { backgroundColor: CLARO, borderRadius: 2 * u })} />
        <View style={parte(16.6, 27, 2.2, 6.5, { backgroundColor: ESCURO, borderRadius: u })} />
        <View style={parte(21.2, 27, 2.2, 6.5, { backgroundColor: ESCURO, borderRadius: u })} />
        <View style={parte(16.1, 32.2, 3.2, 1.8, { backgroundColor: CLARO, borderRadius: u })} />
        <View style={parte(20.7, 32.2, 3.2, 1.8, { backgroundColor: CLARO, borderRadius: u })} />
        <Animated.View
          style={{
            position: 'absolute',
            left: 13.9 * u,
            top: 13 * u,
            transformOrigin: 'bottom',
            transform: [{ rotate: cabeca.interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '10deg'] }) }],
          }}>
          <MaterialCommunityIcons name="dog" size={12.2 * u} color={CARAMELO} />
        </Animated.View>
      </View>
    </View>
  );
}
