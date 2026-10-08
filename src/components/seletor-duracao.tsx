import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { DURACAO_MAX, DURACAO_MIN, textoDuracao } from '@/lib/format';

import { Rotulo, cores } from './ui';

const ATALHOS = [30, 60, 90, 120];

/** Duração de 30 min a 4 h, de meia em meia hora: botões −/+ e atalhos. */
export function SeletorDuracao({ valor, onChange }: { valor: number; onChange: (min: number) => void }) {
  const mudar = (d: number) => onChange(Math.min(DURACAO_MAX, Math.max(DURACAO_MIN, valor + d)));

  const botao = (icone: 'remove' | 'add', delta: number, desabilitado: boolean, rotulo: string) => (
    <Pressable
      onPress={() => mudar(delta)}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 1.5,
        borderColor: desabilitado ? cores.borda : cores.primaria,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? cores.primariaClara : '#fff',
      })}>
      <Ionicons name={icone} size={24} color={desabilitado ? cores.borda : cores.primaria} />
    </Pressable>
  );

  return (
    <View style={{ gap: 10 }}>
      <Rotulo>Duração</Rotulo>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda, padding: 12 }}>
        {botao('remove', -30, valor <= DURACAO_MIN, 'Diminuir duração')}
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: cores.texto }}>{textoDuracao(valor)}</Text>
          <Text style={{ fontSize: 12, color: cores.textoSuave }}>de passeio</Text>
        </View>
        {botao('add', 30, valor >= DURACAO_MAX, 'Aumentar duração')}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {ATALHOS.map((m) => {
          const ativo = m === valor;
          return (
            <Pressable
              key={m}
              onPress={() => onChange(m)}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 999,
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: ativo ? cores.primaria : cores.borda,
                backgroundColor: ativo ? cores.primaria : '#fff',
              }}>
              <Text style={{ color: ativo ? '#fff' : cores.texto, fontWeight: '600' }}>{textoDuracao(m)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
