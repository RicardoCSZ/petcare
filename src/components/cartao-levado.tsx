import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { servicosDoAgendamento, statusAgendamentoLabel } from '@/lib/agendamentos';
import { brl, dataHora, textoServicosPetShop } from '@/lib/format';
import type { AgendamentoLoja } from '@/lib/types';

import { Selo, cores, raio } from './ui';
import { FotoPet } from './visual';

/** Agendamento no pet shop em que o tutor leva o pet, nas listas do tutor. */
export function CartaoLevado({ agendamento: a }: { agendamento: AgendamentoLoja }) {
  const cancelado = a.status === 'cancelado';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/agendamento-loja/[id]', params: { id: a.id } })}
      accessibilityRole="button"
      style={({ pressed }) => ({ backgroundColor: pressed ? cores.fundo : '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 8 })}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <FotoPet foto={a.pet.foto} especie={a.pet.especie} tamanho={52} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }} numberOfLines={2}>
            {textoServicosPetShop(servicosDoAgendamento(a), a.nomesServicos)} · {a.pet.nome}
          </Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }}>{dataHora(a.agendadoPara)}</Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }} numberOfLines={1}>
            {a.petShopNome}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Selo texto={statusAgendamentoLabel[a.status]} cor={cancelado ? cores.perigo : cores.primaria} fundo={cancelado ? cores.perigoClaro : cores.primariaClara} />
        <Selo texto="Você leva" icone="walk-outline" cor={cores.roxo} fundo={cores.roxoClaro} />
        <Text style={{ marginLeft: 'auto', fontWeight: '800', color: cores.texto }}>{brl(a.valorPetShop)}</Text>
      </View>
    </Pressable>
  );
}
