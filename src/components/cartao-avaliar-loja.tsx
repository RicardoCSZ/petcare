import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useWatch } from '@/lib/hooks';
import { avaliarLoja, watchAvaliacaoLojaDoPedido } from '@/lib/lojas';
import { notify } from '@/lib/notify';
import type { Pedido } from '@/lib/types';

import { Botao, Campo, Cartao, Estrelas, Subtitulo, Texto, cores } from './ui';

const ROTULO = ['', 'Ruim', 'Regular', 'Bom', 'Muito bom', 'Excelente'];

/** Transporte concluído: o tutor avalia o pet shop (à parte da avaliação do motorista). */
export function CartaoAvaliarLoja({ pedido }: { pedido: Pedido }) {
  const avaliacao = useWatch(watchAvaliacaoLojaDoPedido, [pedido.id]);
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const loja = pedido.petShopNome ?? 'pet shop';

  if (avaliacao === undefined) return null;
  if (avaliacao) {
    return (
      <Cartao style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="storefront" size={18} color={cores.azul} />
          <Texto negrito>Sua avaliação do {loja}</Texto>
        </View>
        <Estrelas nota={avaliacao.nota} />
        {avaliacao.comentario ? <Texto suave tamanho={14}>{avaliacao.comentario}</Texto> : null}
      </Cartao>
    );
  }

  async function enviar() {
    if (!nota) return notify('Escolha uma nota', 'Toque nas estrelas para avaliar o pet shop.');
    setOcupado(true);
    try {
      await avaliarLoja(pedido, nota, comentario.trim());
    } catch {
      notify('Erro', 'Não foi possível enviar a avaliação.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="storefront" size={20} color={cores.azul} />
        <View style={{ flex: 1 }}>
          <Subtitulo>Como foi no {loja}?</Subtitulo>
        </View>
      </View>
      <Texto suave tamanho={13}>
        Avalie o atendimento da loja ({pedido.pet.nome}). O motorista é avaliado à parte.
      </Texto>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setNota(n)} accessibilityRole="button" accessibilityLabel={`${n} estrela${n > 1 ? 's' : ''}`} hitSlop={4}>
            <Ionicons name={n <= nota ? 'star' : 'star-outline'} size={32} color={n <= nota ? cores.estrela : cores.textoSuave} />
          </Pressable>
        ))}
        {nota ? <Text style={{ marginLeft: 6, fontWeight: '700', color: cores.texto }}>{ROTULO[nota]}</Text> : null}
      </View>
      <Campo value={comentario} onChangeText={setComentario} multiline placeholder="O que achou do banho, da tosa, do cuidado? (opcional)" maxLength={500} />
      <Botao titulo="Avaliar o pet shop" carregando={ocupado} onPress={enviar} />
    </Cartao>
  );
}
