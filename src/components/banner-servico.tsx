import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import type { TipoServico } from '@/lib/types';

import { IconePasseioAnimado } from './icone-passeio';
import { IconePetSitterAnimado } from './icone-petsitter';
import { IconeTransporteAnimado } from './icone-transporte';
import { cores } from './ui';
import { visualServico } from './visual';

/** Fundo claro de cada serviço (do claro da marca a um tom um pouco mais forte). */
const FUNDO: Record<TipoServico, [string, string]> = {
  passeio: ['#F5ECE2', '#EBD9C6'],
  transporte: ['#E6EEFB', '#CFE0FA'],
  petsitter: ['#F0EAFC', '#E2D6FA'],
};

export interface ItemServico {
  icone: keyof typeof Ionicons.glyphMap;
  titulo: string;
}

/**
 * Topo das telas de pedido. Sem título: só o ícone animado grande (como antes).
 * Com título/descrição/itens: um cartão único — ilustração e apresentação no alto, e o que está
 * incluído em grade de duas colunas logo abaixo, no mesmo cartão.
 */
export function BannerServico({ tipo, titulo, descricao, itens }: { tipo: TipoServico; titulo?: string; descricao?: string; itens?: readonly ItemServico[] }) {
  const { cor, claro } = visualServico[tipo];
  const Icone = tipo === 'passeio' ? IconePasseioAnimado : tipo === 'transporte' ? IconeTransporteAnimado : IconePetSitterAnimado;

  if (!titulo && !itens?.length) {
    return (
      <LinearGradient colors={FUNDO[tipo]} style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
        <Icone tamanho={124} cor={cor} />
      </LinearGradient>
    );
  }

  return (
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: cores.borda, backgroundColor: '#fff' }}>
      <LinearGradient colors={FUNDO[tipo]} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Icone tamanho={78} cor={cor} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          {titulo ? <Text style={{ fontSize: 19, fontWeight: '800', color: cores.texto }}>{titulo}</Text> : null}
          {descricao ? <Text style={{ fontSize: 14, color: cores.textoSuave, lineHeight: 20 }}>{descricao}</Text> : null}
        </View>
      </LinearGradient>

      {itens?.length ? (
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: cores.textoSuave, letterSpacing: 0.6 }}>O QUE ESTÁ INCLUÍDO</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 10 }}>
            {itens.map((i) => (
              <View
                key={i.titulo}
                accessible
                accessibilityLabel={i.titulo}
                style={{ width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.fundo, borderRadius: 14, padding: 10 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: claro, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={i.icone} size={18} color={cor} />
                </View>
                <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: cores.texto, lineHeight: 17 }}>{i.titulo}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
