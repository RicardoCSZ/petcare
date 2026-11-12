import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { cores } from './ui';

/** Linha que abre e fecha um bloco de detalhes (ex.: ficha do pet, serviços), com um resumo quando fechada. */
export function Expansivel({
  icone,
  titulo,
  resumo,
  destaque,
  inicialAberto = false,
  primeiro = false,
  children,
}: {
  icone: keyof typeof Ionicons.glyphMap;
  titulo: string;
  resumo?: string;
  /** Aviso ao lado do título (ex.: "cuidados"), em laranja. */
  destaque?: string;
  inicialAberto?: boolean;
  /** Sem a linha divisória em cima (primeiro item do cartão). */
  primeiro?: boolean;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(inicialAberto);
  return (
    <View style={{ borderTopWidth: primeiro ? 0 : 1, borderTopColor: cores.borda }}>
      <Pressable
        onPress={() => setAberto((a) => !a)}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
        <Ionicons name={icone} size={20} color={cores.primaria} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{titulo}</Text>
            {destaque ? (
              <View style={{ backgroundColor: cores.avisoClaro, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
                <Text style={{ color: cores.aviso, fontSize: 11, fontWeight: '800' }}>{destaque}</Text>
              </View>
            ) : null}
          </View>
          {resumo && !aberto ? (
            <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
              {resumo}
            </Text>
          ) : null}
        </View>
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={20} color={cores.textoSuave} />
      </Pressable>
      {aberto ? <View style={{ gap: 8, paddingBottom: 12 }}>{children}</View> : null}
    </View>
  );
}
