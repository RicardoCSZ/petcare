import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { cores } from './ui';

/**
 * Mapa ilustrativo do passeio (tela 8). Substituir por react-native-maps + expo-location
 * quando o rastreamento em tempo real entrar (v2).
 */
export function MapaIlustrativo() {
  const linhas = Array.from({ length: 7 }, (_, i) => i);
  return (
    <View style={{ height: 190, borderRadius: 16, overflow: 'hidden', backgroundColor: '#EEF3EF' }}>
      {linhas.map((i) => (
        <View key={`h${i}`} style={{ position: 'absolute', left: 0, right: 0, top: i * 30 + 8, height: 6, backgroundColor: '#fff' }} />
      ))}
      {linhas.map((i) => (
        <View key={`v${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: i * 60 + 20, width: 6, backgroundColor: '#fff' }} />
      ))}
      <View style={{ position: 'absolute', left: 82, top: 38, width: 124, height: 4, backgroundColor: cores.azul, borderRadius: 2 }} />
      <View style={{ position: 'absolute', left: 202, top: 38, width: 4, height: 92, backgroundColor: cores.azul, borderRadius: 2 }} />
      <View style={{ position: 'absolute', left: 80, top: 38, width: 4, height: 62, backgroundColor: cores.azul, borderRadius: 2 }} />
      <View style={{ position: 'absolute', left: 64, top: 92 }}>
        <Ionicons name="navigate-circle" size={28} color={cores.azul} />
      </View>
      <View style={{ position: 'absolute', left: 186, top: 116, width: 36, height: 36, borderRadius: 18, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' }}>
        <MaterialCommunityIcons name="paw" size={18} color="#fff" />
      </View>
    </View>
  );
}
