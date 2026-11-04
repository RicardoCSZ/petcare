import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';

/**
 * Carro de frente com o cachorro olhando pelo para-brisa. Movimento leve: o carro balança como
 * motor ligado e o cachorro inclina a cabeça. Parado com "reduzir movimento" ligado.
 *
 * Coordenadas numa caixa de 40 × 32 unidades, escaladas para o tamanho pedido.
 */

const W = 40;
const H = 32;

export function IconeTransporteAnimado({ tamanho = 52, cor }: { tamanho?: number; cor: string }) {
  const motor = useRef(new Animated.Value(0)).current;
  const cabeca = useRef(new Animated.Value(0.5)).current;
  const [parado, setParado] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setParado).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setParado);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (parado) {
      motor.setValue(0);
      cabeca.setValue(0.5);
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
    const anims = [vaiVolta(motor, 140), vaiVolta(cabeca, 700, 500)];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [parado, motor, cabeca]);

  const u = (tamanho * 0.78) / W;
  const parte = (x: number, y: number, w: number, h: number, extra?: ViewStyle): ViewStyle => ({
    position: 'absolute',
    left: x * u,
    top: y * u,
    width: w * u,
    height: h * u,
    borderRadius: 2 * u,
    backgroundColor: cor,
    ...extra,
  });

  return (
    <View
      accessible
      accessibilityLabel="Cachorro dentro do carro"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: W * u, height: H * u }}>
        {/* Rodas (paradas; o resto balança por cima) */}
        <View style={parte(5, 24.5, 6, 5.5, { backgroundColor: '#1F2933', borderRadius: 1.8 * u })} />
        <View style={parte(29, 24.5, 6, 5.5, { backgroundColor: '#1F2933', borderRadius: 1.8 * u })} />

        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: W * u,
            height: H * u,
            transform: [{ translateY: motor.interpolate({ inputRange: [0, 1], outputRange: [0, -0.5 * u] }) }],
          }}>
          {/* Cabine com o para-brisa e o cachorro dentro */}
          <View style={parte(7.5, 1.5, 25, 14, { borderTopLeftRadius: 6 * u, borderTopRightRadius: 6 * u })} />
          <View style={parte(10, 4, 20, 10, { backgroundColor: '#DCEBFF', borderTopLeftRadius: 4 * u, borderTopRightRadius: 4 * u, borderRadius: 1.5 * u, overflow: 'hidden' })}>
            <Animated.View
              style={{
                position: 'absolute',
                left: 2.8 * u,
                top: 0.2 * u,
                transformOrigin: 'bottom',
                transform: [{ rotate: cabeca.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '9deg'] }) }],
              }}>
              <MaterialCommunityIcons name="dog" size={14.5 * u} color="#C27C3E" />
            </Animated.View>
          </View>

          {/* Retrovisores */}
          <View style={parte(3, 11, 4.5, 2.6, { borderRadius: u })} />
          <View style={parte(32.5, 11, 4.5, 2.6, { borderRadius: u })} />

          {/* Carroceria, faróis e grade */}
          <View style={parte(3, 13.5, 34, 12, { borderRadius: 4 * u })} />
          <View style={parte(6, 16.5, 5, 4, { backgroundColor: '#FFF6D6', borderRadius: 2 * u })} />
          <View style={parte(29, 16.5, 5, 4, { backgroundColor: '#FFF6D6', borderRadius: 2 * u })} />
          <View style={parte(14, 18, 12, 2.6, { backgroundColor: '#fff', opacity: 0.35, borderRadius: u })} />
          <View style={parte(16, 22, 8, 1.2, { backgroundColor: '#fff', opacity: 0.35, borderRadius: u })} />
        </Animated.View>
      </View>
    </View>
  );
}
