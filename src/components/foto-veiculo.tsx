import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { escolherImagem, FOTO_VEICULO, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';

import { cores, raio } from './ui';

/** Formato da foto do carro (o mesmo do recorte em FOTO_VEICULO). */
const PROPORCAO = 16 / 10;

/** Foto do carro do motorista (perfil.fotoVeiculo), no formato em que foi recortada. */
export function FotoVeiculo({ foto }: { foto: string }) {
  return (
    <Image source={{ uri: foto }} style={{ width: '100%', aspectRatio: PROPORCAO, borderRadius: raio.m }} resizeMode="cover" accessibilityLabel="Foto do carro" />
  );
}

/** Motorista envia ou troca a foto do carro (ajuda o tutor e a loja a reconhecerem na hora da busca). */
export function EditorFotoVeiculo({ foto, onChange }: { foto?: string | null; onChange: (foto: string | null) => Promise<void> }) {
  const [carregando, setCarregando] = useState(false);

  async function escolher() {
    const origem = await perguntarOrigem('Foto do carro');
    if (!origem) return;
    setCarregando(true);
    try {
      const img = await escolherImagem(origem, FOTO_VEICULO);
      if (img) await onChange(img);
    } catch {
      notify('Erro', 'Não foi possível usar essa imagem.');
    } finally {
      setCarregando(false);
    }
  }

  async function remover() {
    if (!(await confirm('Remover foto', 'Remover a foto do carro?', 'Remover'))) return;
    setCarregando(true);
    await onChange(null).catch(() => notify('Erro', 'Não foi possível remover a foto.'));
    setCarregando(false);
  }

  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={escolher} disabled={carregando} accessibilityRole="button" accessibilityLabel={foto ? 'Trocar a foto do carro' : 'Enviar a foto do carro'}>
        {foto ? (
          <FotoVeiculo foto={foto} />
        ) : (
          <View
            style={{
              aspectRatio: PROPORCAO,
              borderRadius: raio.m,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: cores.borda,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: cores.fundo,
            }}>
            <Ionicons name="car-sport-outline" size={36} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Enviar foto do carro</Text>
          </View>
        )}
        {carregando && (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={cores.primaria} />
          </View>
        )}
      </Pressable>
      {foto ? (
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Text onPress={escolher} style={{ color: cores.primaria, fontWeight: '700' }}>
            Trocar foto
          </Text>
          <Text onPress={remover} style={{ color: cores.perigo, fontWeight: '700' }}>
            Remover
          </Text>
        </View>
      ) : null}
    </View>
  );
}
