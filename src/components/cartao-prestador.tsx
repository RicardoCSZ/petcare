import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { brl } from '@/lib/format';
import { formatarDistancia } from '@/lib/geo';
import { emDestaque } from '@/lib/indicacao';
import type { Perfil } from '@/lib/types';

import { BotaoFavorito } from './botao-favorito';
import { Cartao, Nota, cores } from './ui';
import { SelosServicos } from './visual';
import { AvatarOnline } from './online';

/** Cartão da tela 7: foto, nota, serviços, experiência, local, preço e "Selecionar". */
export function CartaoPrestador({
  prestador,
  preco,
  onSelecionar,
  ocupado,
  distanciaKm,
}: {
  prestador: Perfil;
  preco: number | null;
  /** Do bairro do tutor ao do prestador (aproximada). */
  distanciaKm?: number | null;
  onSelecionar: () => void;
  ocupado?: boolean;
}) {
  const [agora] = useState(() => Date.now());
  return (
    <Cartao onPress={() => router.push(`/prestador-perfil/${prestador.id}`)} style={{ gap: 10 }}>
      {emDestaque(prestador, agora) && (
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.avisoClaro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Ionicons name="sparkles" size={12} color={cores.aviso} />
          <Text style={{ color: cores.aviso, fontWeight: '800', fontSize: 12 }}>Destaque</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <AvatarOnline uid={prestador.id} foto={prestador.foto} nome={prestador.nome} tamanho={60} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto, flex: 1 }}>
              {prestador.nome} {prestador.verificado && <Ionicons name="shield-checkmark" size={16} color={cores.primaria} />}
            </Text>
            <BotaoFavorito prestadorId={prestador.id} />
          </View>
          <Nota nota={prestador.avaliacao} total={prestador.aceitos ?? 0} rotulo="serviços" />
          <SelosServicos servicos={prestador.servicos ?? []} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="ribbon-outline" size={14} color={cores.textoSuave} />
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{prestador.anosExperiencia ?? 0} anos de experiência</Text>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
          <Ionicons name="location-outline" size={14} color={cores.textoSuave} />
          <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
            {distanciaKm != null ? `~${formatarDistancia(distanciaKm * 1000)} · ` : ''}
            {[prestador.bairro, prestador.cidade].filter(Boolean).join(', ')}
          </Text>
        </View>
        {preco != null && <Text style={{ fontWeight: '800', color: cores.texto, marginRight: 10 }}>{brl(preco)}</Text>}
        <Pressable
          onPress={onSelecionar}
          disabled={ocupado}
          style={({ pressed }) => ({ backgroundColor: cores.primaria, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10, opacity: pressed || ocupado ? 0.7 : 1 })}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{ocupado ? 'Enviando…' : 'Selecionar'}</Text>
        </Pressable>
      </View>
    </Cartao>
  );
}
