import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';

import type { Pet } from '@/lib/types';

import { Cartao, Texto, cores } from './ui';
import { FotoPet } from './visual';

export function CartaoPet({ pet }: { pet: Pet }) {
  return (
    <Cartao onPress={() => router.push(`/pet/${pet.id}`)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <FotoPet foto={pet.foto} especie={pet.especie} tamanho={56} raio={14} />
        <View style={{ flex: 1 }}>
          <Texto negrito>{pet.nome}</Texto>
          <Texto suave tamanho={13}>
            {pet.raca} · {pet.idadeAnos} {pet.idadeAnos === 1 ? 'ano' : 'anos'} · {pet.pesoKg} kg
          </Texto>
        </View>
        <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
      </View>
    </Cartao>
  );
}
