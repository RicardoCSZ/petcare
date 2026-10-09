import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

/**
 * Pessoa passeando com o cachorro na guia, andando: passos alternados (um sobe enquanto o outro
 * desce) e o chão correndo para trás. Fica parado com "reduzir movimento" ligado no aparelho.
 */
export function IconePasseioAnimado({ tamanho = 52, cor }: { tamanho?: number; cor: string }) {
  const passo = useRef(new Animated.Value(0)).current;
  const chao = useRef(new Animated.Value(0)).current;
  const [parado, setParado] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setParado).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setParado);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (parado) {
      passo.setValue(0);
      chao.setValue(0);
      return;
    }
    const andar = Animated.loop(
      Animated.sequence([
        Animated.timing(passo, { toValue: 1, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(passo, { toValue: 0, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    const correr = Animated.loop(Animated.timing(chao, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    andar.start();
    correr.start();
    return () => {
      andar.stop();
      correr.stop();
    };
  }, [parado, passo, chao]);

  const s = tamanho / 52; // proporções desenhadas para 52 px
  const pessoaY = passo.interpolate({ inputRange: [0, 1], outputRange: [0, -2 * s] });
  const pessoaGiro = passo.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });
  const caoY = passo.interpolate({ inputRange: [0, 1], outputRange: [-1.5 * s, 0.5 * s] });
  const chaoX = chao.interpolate({ inputRange: [0, 1], outputRange: [0, -12 * s] });

  return (
    <View
      accessible
      accessibilityLabel="Pessoa passeando com o cachorro"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: 40 * s, height: 30 * s }}>
        {/* Guia: da mão da pessoa à coleira do cachorro */}
        <View
          style={{
            position: 'absolute',
            left: 12 * s,
            top: 14 * s,
            width: 12 * s,
            height: 1.5 * s,
            backgroundColor: cor,
            opacity: 0.7,
            transform: [{ rotate: '22deg' }],
          }}
        />
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, transform: [{ translateY: pessoaY }, { rotate: pessoaGiro }] }}>
          <MaterialCommunityIcons name="walk" size={26 * s} color={cor} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', right: 0, bottom: 1 * s, transform: [{ translateY: caoY }] }}>
          <MaterialCommunityIcons name="dog-side" size={17 * s} color={cor} />
        </Animated.View>
      </View>
      {/* Chão correndo: tracinhos que se repetem a cada 12 px */}
      <Animated.View style={{ position: 'absolute', bottom: 9 * s, left: 6 * s, flexDirection: 'row', gap: 6 * s, transform: [{ translateX: chaoX }] }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ width: 6 * s, height: 1.5 * s, borderRadius: 1, backgroundColor: cor, opacity: 0.35 }} />
        ))}
      </Animated.View>
    </View>
  );
}
