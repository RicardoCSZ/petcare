import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cores } from './ui';

type Conteudo = ReactNode | ((p: { tintColor?: string; children: string }) => ReactNode);

/**
 * Cabeçalho verde de todas as telas (mesmo desenho do cabeçalho de início): voltar, título e uma
 * ação opcional à direita, em branco. Usado como `header` da pilha e das abas (app/_layout.tsx,
 * components/tabs-papel.tsx); respeita `title`, `headerTitle` e `headerRight` de cada tela.
 */
export function CabecalhoTela({
  titulo,
  tituloCustom,
  direita,
  onVoltar,
}: {
  titulo: string;
  tituloCustom?: Conteudo;
  direita?: Conteudo;
  onVoltar?: () => void;
}) {
  const render = (c: Conteudo | undefined) => (typeof c === 'function' ? c({ tintColor: '#fff', children: titulo }) : c);
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: cores.primaria, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, minHeight: 58 }}>
        {onVoltar && (
          <Pressable
            onPress={onVoltar}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            hitSlop={8}
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-back" size={20} color="#fff" />
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          {tituloCustom ? (
            render(tituloCustom)
          ) : (
            <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 20, fontWeight: '800' }} numberOfLines={1}>
              {titulo}
            </Text>
          )}
        </View>
        {direita ? <View style={{ minWidth: 38, alignItems: 'flex-end' }}>{render(direita)}</View> : null}
      </View>
    </SafeAreaView>
  );
}
