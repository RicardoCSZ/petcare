import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { notify } from '@/lib/notify';
import type { AjusteFoto } from '@/lib/types';

import { AJUSTE_PADRAO, FotoAjustada, ZOOM_MAX } from './foto-ajustavel';
import { cores } from './ui';

/**
 * Foto de capa com o mesmo enquadramento da foto do pet: com `onSalvar`, o botão de ajustar
 * libera arrastar, zoom + e −, Centralizar e Salvar. Sem `onSalvar`, só mostra enquadrada.
 */
export function CapaAjustavel({
  uri,
  ajuste,
  altura = 180,
  raio = 18,
  onSalvar,
}: {
  uri: string;
  ajuste?: AjusteFoto | null;
  altura?: number;
  raio?: number;
  onSalvar?: (a: AjusteFoto) => Promise<void>;
}) {
  /** Rascunho do enquadramento; null = fora do modo de ajuste. */
  const [rascunho, setRascunho] = useState<AjusteFoto | null>(null);
  const [salvando, setSalvando] = useState(false);

  const zoom = (passo: number) =>
    setRascunho((a) => a && { ...a, zoom: Math.min(ZOOM_MAX, Math.max(1, Math.round((a.zoom + passo) * 10) / 10)) });

  async function salvar() {
    if (!rascunho || !onSalvar) return;
    setSalvando(true);
    try {
      await onSalvar(rascunho);
      setRascunho(null);
    } catch {
      notify('Erro', 'Não foi possível salvar o ajuste.');
    } finally {
      setSalvando(false);
    }
  }

  const botao = (icone: keyof typeof Ionicons.glyphMap, onPress: () => void, rotulo: string, desativado = false) => (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      accessibilityLabel={rotulo}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <Ionicons name={icone} size={19} color={cores.texto} />
    </Pressable>
  );

  return (
    <View style={{ height: altura, borderRadius: raio, overflow: 'hidden', backgroundColor: cores.azulClaro }}>
      <FotoAjustada uri={uri} ajuste={rascunho ?? ajuste} onChange={rascunho ? setRascunho : undefined} />
      {onSalvar && rascunho && (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', top: 10, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 }}>
            <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>Arraste para posicionar</Text>
          </View>
          <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {botao('remove', () => zoom(-0.2), 'Diminuir zoom', rascunho.zoom <= 1)}
            {botao('add', () => zoom(0.2), 'Aumentar zoom', rascunho.zoom >= ZOOM_MAX)}
            {botao('refresh', () => setRascunho(AJUSTE_PADRAO), 'Centralizar')}
            <View style={{ flex: 1 }} />
            {botao('close', () => setRascunho(null), 'Cancelar ajuste')}
            <Pressable
              onPress={salvar}
              disabled={salvando}
              accessibilityLabel="Salvar ajuste"
              style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: cores.primaria, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {salvando ? <ActivityIndicator color="#fff" /> : <Ionicons name="checkmark" size={19} color="#fff" />}
              <Text style={{ color: '#fff', fontWeight: '700' }}>Salvar</Text>
            </Pressable>
          </View>
        </>
      )}
      {onSalvar && !rascunho && (
        <Pressable
          onPress={() => setRascunho(ajuste ?? AJUSTE_PADRAO)}
          accessibilityRole="button"
          accessibilityLabel="Ajustar foto"
          style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Ionicons name="expand" size={16} color={cores.texto} />
          <Text style={{ color: cores.texto, fontWeight: '700', fontSize: 13 }}>Ajustar foto</Text>
        </Pressable>
      )}
    </View>
  );
}
