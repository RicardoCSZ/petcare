import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { MAX_ROTINA, MAX_TAREFA, SUGESTOES_ROTINA } from '@/lib/diario';
import { notify } from '@/lib/notify';

import { Cartao, Texto, cores } from './ui';

/**
 * Rotina da visita do pet sitter: sugestões para tocar e itens próprios. Vira o checklist
 * que o cuidador marca durante a visita (diário de cuidados).
 */
export function SeletorRotina({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  const [novo, setNovo] = useState('');
  const opcoes = [...SUGESTOES_ROTINA, ...valor.filter((v) => !SUGESTOES_ROTINA.includes(v))];

  function alternar(item: string) {
    if (valor.includes(item)) return onChange(valor.filter((v) => v !== item));
    if (valor.length >= MAX_ROTINA) return notify('Rotina cheia', `Escolha até ${MAX_ROTINA} itens.`);
    onChange([...valor, item]);
  }

  function adicionar() {
    const t = novo.trim().replace(/\s+/g, ' ');
    if (t.length < 2) return;
    if (!valor.some((v) => v.toLowerCase() === t.toLowerCase())) alternar(t);
    setNovo('');
  }

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="list-outline" size={18} color={cores.roxo} />
        <Text style={{ flex: 1, fontWeight: '800', color: cores.texto }}>Rotina de cada dia</Text>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>
          {valor.length}/{MAX_ROTINA}
        </Text>
      </View>
      <Texto suave tamanho={13}>
        O cuidador marca cada item como feito, todos os dias da hospedagem, e você acompanha pelo diário (como um prontuário).
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {opcoes.map((item) => {
          const sel = valor.includes(item);
          return (
            <Pressable
              key={item}
              onPress={() => alternar(item)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sel }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1.5,
                borderColor: sel ? cores.roxo : cores.borda,
                backgroundColor: sel ? cores.roxoClaro : '#fff',
              }}>
              <Ionicons name={sel ? 'checkmark-circle' : 'add-circle-outline'} size={16} color={sel ? cores.roxo : cores.textoSuave} />
              <Text style={{ color: cores.texto, fontWeight: sel ? '700' : '500', fontSize: 13 }}>{item}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          value={novo}
          onChangeText={setNovo}
          onSubmitEditing={adicionar}
          placeholder="Outro item (ex.: fechar as janelas)"
          placeholderTextColor={cores.textoSuave}
          maxLength={MAX_TAREFA}
          returnKeyType="done"
          style={{ flex: 1, borderWidth: 1, borderColor: cores.borda, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, color: cores.texto }}
        />
        <Pressable
          onPress={adicionar}
          accessibilityLabel="Adicionar item"
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.roxo, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>
    </Cartao>
  );
}
