import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { PetResumo } from '@/lib/types';

import { Subtitulo, Texto, cores } from './ui';

const porteLabel = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' };

function Bloco({ icone, valor, rotulo }: { icone: ReactNode; valor: string; rotulo: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12 }}>
      {icone}
      <Text style={{ fontWeight: '700', color: cores.texto, textAlign: 'center' }} numberOfLines={2}>
        {valor}
      </Text>
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

/** Porte / Temperamento / Castrado + vacinas + observações. Usada no perfil do pet e no pedido. */
export function FichaPet({ pet }: { pet: PetResumo }) {
  const cor = cores.primaria;
  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda }}>
        <Bloco icone={<MaterialCommunityIcons name="ruler" size={24} color={cor} />} valor={porteLabel[pet.porte]} rotulo="Porte" />
        <View style={{ width: 1, backgroundColor: cores.borda, marginVertical: 12 }} />
        <Bloco icone={<MaterialCommunityIcons name="emoticon-happy-outline" size={24} color={cor} />} valor={pet.temperamento || '—'} rotulo="Temperamento" />
        <View style={{ width: 1, backgroundColor: cores.borda, marginVertical: 12 }} />
        <Bloco icone={<MaterialCommunityIcons name="paw" size={24} color={cor} />} valor={pet.castrado ? 'Castrado' : 'Não castrado'} rotulo="Status" />
      </View>

      <View style={{ gap: 8 }}>
        <Subtitulo>Vacinas</Subtitulo>
        {pet.vacinas.length === 0 ? (
          <Texto suave>Nenhuma informada</Texto>
        ) : (
          pet.vacinas.map((v) => (
            <View key={v} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="checkmark-circle" size={20} color={cores.sucesso} />
              <Texto>{v}</Texto>
            </View>
          ))
        )}
      </View>

      <View style={{ gap: 4 }}>
        <Subtitulo>Necessidades especiais</Subtitulo>
        <Texto suave>{pet.necessidadesEspeciais || 'Não possui'}</Texto>
      </View>

      <View style={{ gap: 4 }}>
        <Subtitulo>Observações</Subtitulo>
        {pet.observacoes ? (
          <View style={{ flexDirection: 'row', gap: 8, backgroundColor: cores.avisoClaro, padding: 12, borderRadius: 12 }}>
            <Ionicons name="alert-circle" size={20} color={cores.aviso} />
            <View style={{ flex: 1 }}>
              <Texto>{pet.observacoes}</Texto>
            </View>
          </View>
        ) : (
          <Texto suave>Nenhuma</Texto>
        )}
      </View>
    </View>
  );
}
