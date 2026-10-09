import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';

/**
 * Pessoa caminhando com o cachorro na guia, desenhados em partes (cabeça, tronco, braços, pernas,
 * rabo) e animados num ciclo de passada: pernas e braços balançam em oposição, o corpo sobe a cada
 * passo e o cachorro trota com as patas em diagonal e abana o rabo.
 * Fica parado com "reduzir movimento" ligado no aparelho.
 *
 * Coordenadas desenhadas numa caixa de 44 × 32 unidades, escaladas para o tamanho pedido.
 */

const W = 44;
const H = 32;

export function IconePasseioAnimado({ tamanho = 52, cor }: { tamanho?: number; cor: string }) {
  const passo = useRef(new Animated.Value(0)).current; // pêndulo 0 → 1 → 0 (uma passada de cada perna)
  const rabo = useRef(new Animated.Value(0)).current;
  const [parado, setParado] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setParado).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setParado);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (parado) {
      passo.setValue(0.5);
      rabo.setValue(0.5);
      return;
    }
    const ida = (v: Animated.Value, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      );
    const anims = [
      ida(passo, 380),
      ida(rabo, 160),
    ];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [parado, passo, rabo]);

  const u = (tamanho * 0.8) / W; // unidade → px
  const giro = (graus: number) => passo.interpolate({ inputRange: [0, 1], outputRange: [`${-graus}deg`, `${graus}deg`] });
  // Corpo sobe no meio de cada passada (duas vezes por ciclo).
  const sobe = (px: number) => passo.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -px * u, 0] });

  /** Retângulo arredondado posicionado em unidades. */
  const parte = (x: number, y: number, w: number, h: number, extra?: ViewStyle): ViewStyle => ({
    position: 'absolute',
    left: x * u,
    top: y * u,
    width: w * u,
    height: h * u,
    borderRadius: Math.min(w, h) * u * 0.5,
    backgroundColor: cor,
    ...extra,
  });

  /** Membro que balança a partir do ponto de cima (quadril / ombro). */
  const membro = (x: number, y: number, w: number, h: number, rotate: Animated.AnimatedInterpolation<string>) => (
    <Animated.View style={[parte(x, y, w, h), { transformOrigin: 'top', transform: [{ rotate }] }]} />
  );

  return (
    <View
      accessible
      accessibilityLabel="Pessoa caminhando com o cachorro"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: W * u, height: H * u, marginTop: -2 * u }}>
        {/* ---------- Pessoa ---------- */}
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: W * u, height: H * u, transform: [{ translateY: sobe(0.8) }] }}>
          {/* braço de trás e perna de trás (mais claros, dão profundidade) */}
          <View style={{ opacity: 0.45 }}>
            {membro(9.2, 9, 2, 8, giro(-22))}
            {membro(9.2, 17, 2.4, 10, giro(26))}
          </View>
          <View style={parte(7.6, 1, 5.6, 5.6)} />
          <View style={[parte(8.6, 7.4, 3.6, 10.6), { transform: [{ rotate: '6deg' }] }]} />
          {membro(9.4, 17, 2.4, 10, giro(-26))}
          {/* braço da frente segura a guia: balança pouco */}
          {membro(10, 9, 2, 7.5, passo.interpolate({ inputRange: [0, 1], outputRange: ['-38deg', '-30deg'] }))}
        </Animated.View>

        {/* Guia: da mão até a coleira */}
        <View style={parte(15, 15, 20.6, 0.9, { borderRadius: 1, transformOrigin: 'left', transform: [{ rotate: '6deg' }], opacity: 0.8 })} />

        {/* ---------- Cachorro ---------- */}
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: W * u, height: H * u, transform: [{ translateY: sobe(0.6) }] }}>
          {/* rabo abanando */}
          <Animated.View
            style={[
              parte(25, 14.5, 1.4, 5.5),
              { transformOrigin: 'bottom', transform: [{ rotate: rabo.interpolate({ inputRange: [0, 1], outputRange: ['10deg', '55deg'] }) }] },
            ]}
          />
          {/* patas de trás do lado de lá (claras) + diagonal oposta */}
          <View style={{ opacity: 0.45 }}>
            {membro(27, 21.5, 1.7, 6.5, giro(-24))}
            {membro(34.5, 21.5, 1.7, 6.5, giro(24))}
          </View>
          <View style={parte(25.8, 18, 11.5, 5)} />
          {membro(28.2, 21.5, 1.7, 6.5, giro(24))}
          {membro(35.6, 21.5, 1.7, 6.5, giro(-24))}
          {/* cabeça, focinho e orelha */}
          <View style={parte(35.2, 15, 3, 5, { borderRadius: u, transform: [{ rotate: '25deg' }] })} />
          <View style={parte(35.6, 12.6, 5.2, 4.4)} />
          <View style={parte(39.2, 14.4, 4.4, 2.4, { borderRadius: u * 1.2 })} />
          <View style={parte(35.4, 13, 2, 4.6, { borderRadius: u, transformOrigin: 'top', transform: [{ rotate: '18deg' }], backgroundColor: '#0E4F3B' })} />
        </Animated.View>
      </View>

    </View>
  );
}
