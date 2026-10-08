import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { alternarFavorito, watchFavoritos } from '@/lib/favoritos';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';

import { cores } from './ui';

/** Coração de favoritar prestador (só para tutores). */
export function BotaoFavorito({ prestadorId, tamanho = 24 }: { prestadorId: string; tamanho?: number }) {
  const { user, perfil } = useAuth();
  const ids = useWatch(watchFavoritos, user && perfil?.papel === 'tutor' ? [user.uid] : null);
  const [ocupado, setOcupado] = useState(false);
  if (!user || perfil?.papel !== 'tutor' || !ids) return null;

  const favorito = ids.includes(prestadorId);

  async function alternar() {
    setOcupado(true);
    try {
      await alternarFavorito(user!.uid, prestadorId, favorito);
    } catch {
      notify('Erro', 'Não foi possível atualizar seus favoritos.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Pressable
      onPress={alternar}
      disabled={ocupado}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={favorito ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      accessibilityState={{ selected: favorito }}
      style={({ pressed }) => ({ opacity: pressed || ocupado ? 0.5 : 1, padding: 2 })}>
      <Ionicons name={favorito ? 'heart' : 'heart-outline'} size={tamanho} color={favorito ? cores.perigo : cores.textoSuave} />
    </Pressable>
  );
}
