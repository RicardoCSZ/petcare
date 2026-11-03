import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { STATUS_DIARIO, diaDaHospedagem, rotinaPorDia, situacaoRotina, tipoRegistro, watchDiario } from '@/lib/diario';
import { useWatch } from '@/lib/hooks';
import type { Pedido } from '@/lib/types';

import { cores, raio } from './ui';

/** Resumo do diário de cuidados no pedido de pet sitter: progresso da rotina e último registro. */
export function CartaoDiario({ pedido, souPrestador }: { pedido: Pedido; souPrestador: boolean }) {
  const registros = useWatch(watchDiario, [pedido.id]);
  const [agora] = useState(() => Date.now());
  const visivel = pedido.tipo === 'petsitter' && ['aceito', 'a_caminho', 'em_andamento', 'concluido'].includes(pedido.status);
  if (!visivel || !registros) return null;

  // Hospedagem: progresso de hoje.
  const dia = rotinaPorDia(pedido) && pedido.status === 'em_andamento' ? diaDaHospedagem(pedido, agora) : null;
  const { feitos, total } = situacaoRotina(pedido, registros, dia);
  const ultimo = [...registros].reverse().find((r) => r.tipo !== 'tarefa');
  const registrando = souPrestador && STATUS_DIARIO.includes(pedido.status);
  const ocorrencias = registros.filter((r) => r.tipo === 'ocorrencia').length;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/diario/[id]', params: { id: pedido.id } })}
      accessibilityRole="button"
      style={({ pressed }) => ({
        backgroundColor: pressed ? cores.roxoClaro : '#fff',
        borderRadius: raio.g,
        borderWidth: registrando ? 2 : 1,
        borderColor: registrando ? cores.roxo : cores.borda,
        padding: 14,
        gap: 10,
      })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.roxoClaro, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="clipboard-outline" size={20} color={cores.roxo} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Diário de cuidados</Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }}>
            {registrando
              ? dia != null
                ? `Rotina de hoje (dia ${dia + 1}): ${feitos} de ${total}`
                : 'Marque a rotina e registre a visita'
              : total
                ? `Rotina${dia != null ? ` de hoje` : ''}: ${feitos} de ${total} feitos`
                : `${registros.length} registro${registros.length === 1 ? '' : 's'}`}
          </Text>
        </View>
        {ocorrencias > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FDECEC', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Ionicons name="warning" size={12} color={cores.perigo} />
            <Text style={{ color: cores.perigo, fontWeight: '800', fontSize: 12 }}>{ocorrencias}</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
      </View>
      {total > 0 && (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: cores.borda, overflow: 'hidden' }}>
          <View style={{ width: `${(feitos / total) * 100}%`, height: 6, backgroundColor: cores.sucesso }} />
        </View>
      )}
      {ultimo && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name={tipoRegistro(ultimo.tipo).icone} size={14} color={tipoRegistro(ultimo.tipo).cor} />
          <Text style={{ flex: 1, fontSize: 13, color: cores.texto }} numberOfLines={1}>
            <Text style={{ fontWeight: '700' }}>{tipoRegistro(ultimo.tipo).rotulo}</Text>
            {ultimo.nota ? ` · ${ultimo.nota}` : ''}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
