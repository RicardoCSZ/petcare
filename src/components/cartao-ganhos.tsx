import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { brl } from '@/lib/format';

import { raio } from './ui';

const CHAVE = 'petcare.ganhosVisiveis';
const OCULTO = 'R$ ****';

/** Ganhos no início do prestador: escondidos com asteriscos até tocar no olho (a escolha fica no aparelho). */
export function CartaoGanhos({ mes, total, servicos }: { mes: number; total: number; servicos: number }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((v) => setVisivel(v === '1'))
      .catch(() => {});
  }, []);

  function alternar() {
    const novo = !visivel;
    setVisivel(novo);
    AsyncStorage.setItem(CHAVE, novo ? '1' : '0').catch(() => {});
  }

  return (
    <LinearGradient colors={['#A06B38', '#8B5A2B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 18, flexDirection: 'row', overflow: 'hidden' }}>
      <Ionicons name="paw" size={120} color="rgba(255,255,255,0.08)" style={{ position: 'absolute', left: '42%', bottom: -34, transform: [{ rotate: '-20deg' }] }} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>Ganhos neste mês</Text>
          <Pressable onPress={alternar} hitSlop={12} accessibilityRole="button" accessibilityLabel={visivel ? 'Esconder valores' : 'Mostrar valores'}>
            <Ionicons name={visivel ? 'eye-outline' : 'eye-off-outline'} size={18} color="#fff" />
          </Pressable>
        </View>
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{visivel ? brl(mes) : OCULTO}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', justifyContent: 'flex-end', gap: 2 }}>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Total recebido</Text>
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{visivel ? brl(total) : OCULTO}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>
          {servicos} {servicos === 1 ? 'serviço' : 'serviços'}
        </Text>
      </View>
    </LinearGradient>
  );
}
