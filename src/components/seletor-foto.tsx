import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { FOTO_PERFIL, escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';

import { Avatar, cores, type NomeIcone } from './ui';

/**
 * Foto redonda com botão de câmera + "Adicionar/Alterar foto" e "Remover" (como no CareLink).
 * Fotos ficam como JPEG pequeno em data URI no próprio documento (sem Storage no plano Spark).
 * Sem `nome`, a foto vazia mostra `iconeVazio` (pets); com `nome`, as iniciais (pessoas).
 */
export function SeletorFoto({
  foto,
  onChange,
  tamanho = 120,
  iconeVazio = 'paw',
  nome,
  titulo = 'Foto',
}: {
  foto?: string | null;
  onChange: (foto: string | null) => void | Promise<void>;
  tamanho?: number;
  iconeVazio?: NomeIcone;
  nome?: string;
  titulo?: string;
}) {
  const [carregando, setCarregando] = useState(false);

  async function escolher() {
    const origem = await perguntarOrigem(titulo);
    if (!origem) return;
    setCarregando(true);
    try {
      const img = await escolherImagem(origem, FOTO_PERFIL);
      if (img) await onChange(img);
    } catch {
      notify('Erro', 'Não foi possível usar essa imagem.');
    } finally {
      setCarregando(false);
    }
  }

  async function remover() {
    if (!(await confirm('Remover foto', 'Deseja remover a foto?', 'Remover'))) return;
    setCarregando(true);
    try {
      await onChange(null);
    } catch {
      notify('Erro', 'Não foi possível remover a foto.');
    } finally {
      setCarregando(false);
    }
  }

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable onPress={escolher} disabled={carregando} accessibilityRole="button" accessibilityLabel={titulo}>
        <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, overflow: 'hidden', borderWidth: 3, borderColor: '#fff' }}>
          {foto ? (
            <Image source={{ uri: foto }} style={{ width: '100%', height: '100%' }} />
          ) : nome ? (
            <Avatar nome={nome} tamanho={tamanho - 6} />
          ) : (
            <View style={{ flex: 1, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={iconeVazio} size={tamanho * 0.4} color={cores.primaria} />
            </View>
          )}
        </View>
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: cores.primaria,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 3,
            borderColor: '#fff',
          }}>
          {carregando ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="camera" size={16} color="#fff" />}
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable onPress={escolher} disabled={carregando} hitSlop={8}>
          <Text style={{ color: cores.primaria, fontWeight: '700' }}>{foto ? 'Alterar foto' : 'Adicionar foto'}</Text>
        </Pressable>
        {foto ? (
          <Pressable onPress={remover} disabled={carregando} hitSlop={8}>
            <Text style={{ color: cores.perigo, fontWeight: '600' }}>Remover</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
