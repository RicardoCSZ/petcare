import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FichaPet } from '@/components/ficha-pet';
import { AJUSTE_PADRAO, FotoAjustada, ZOOM_MAX } from '@/components/foto-ajustavel';
import { Botao, Carregando, Link, Subtitulo, Texto, cores } from '@/components/ui';
import { ajustarFotoPet, atualizarFotoPet, excluirPet, watchPet } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import { FOTO_PET, escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';
import type { AjusteFoto } from '@/lib/types';

/** Tela 5 — Detalhe do pet. */
export default function PerfilPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pet = useWatch(watchPet, [id]);
  const topo = useSafeAreaInsets().top;
  const [salvandoFoto, setSalvandoFoto] = useState(false);
  /** Rascunho do enquadramento enquanto o dono ajusta a foto; null = fora do modo de ajuste. */
  const [ajuste, setAjuste] = useState<AjusteFoto | null>(null);

  if (pet === undefined) return <Carregando />;
  if (!pet) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 12 }}>
        <Texto>Pet não encontrado.</Texto>
        <Link onPress={() => router.back()}>Voltar</Link>
      </SafeAreaView>
    );
  }

  async function excluir() {
    if (!(await confirm('Excluir pet', `Excluir ${pet!.nome}? Pedidos antigos continuam no histórico.`, 'Excluir'))) return;
    try {
      await excluirPet(pet!.id);
      router.back();
    } catch {
      notify('Erro', 'Não foi possível excluir.');
    }
  }

  async function trocarFoto() {
    const origem = await perguntarOrigem(`Foto de ${pet!.nome}`);
    if (!origem) return;
    setSalvandoFoto(true);
    try {
      const img = await escolherImagem(origem, FOTO_PET);
      if (img) {
        await atualizarFotoPet(pet!.id, img);
        setAjuste(AJUSTE_PADRAO); // já abre o enquadramento
      }
    } catch {
      notify('Erro', 'Não foi possível salvar a foto.');
    } finally {
      setSalvandoFoto(false);
    }
  }

  async function salvarAjuste() {
    if (!ajuste) return;
    setSalvandoFoto(true);
    try {
      await ajustarFotoPet(pet!.id, ajuste);
      setAjuste(null);
    } catch {
      notify('Erro', 'Não foi possível salvar o ajuste.');
    } finally {
      setSalvandoFoto(false);
    }
  }

  const zoom = (passo: number) =>
    setAjuste((a) => a && { ...a, zoom: Math.min(ZOOM_MAX, Math.max(1, Math.round((a.zoom + passo) * 10) / 10)) });

  async function removerFoto() {
    if (!(await confirm('Remover foto', `Remover a foto de ${pet!.nome}?`, 'Remover'))) return;
    await atualizarFotoPet(pet!.id, null).catch(() => notify('Erro', 'Não foi possível remover a foto.'));
  }

  const botaoFoto = (icone: 'remove' | 'add' | 'refresh' | 'close' | 'expand', onPress: () => void, rotulo: string, desativado = false) => (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      accessibilityLabel={rotulo}
      style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <Ionicons name={icone} size={20} color={cores.texto} />
    </Pressable>
  );

  const botaoTopo = (icone: 'arrow-back' | 'pencil', onPress: () => void) => (
    <Pressable
      onPress={onPress}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icone} size={20} color={cores.texto} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ height: 300 }}>
          {pet.foto ? (
            <FotoAjustada uri={pet.foto} ajuste={ajuste ?? pet.fotoAjuste} onChange={ajuste ? setAjuste : undefined} />
          ) : (
            <LinearGradient colors={[cores.primariaClara, '#CFE9DE']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <MaterialCommunityIcons name={pet.especie === 'gato' ? 'cat' : pet.especie === 'cachorro' ? 'dog' : 'paw'} size={120} color={cores.primaria} />
              <Pressable
                onPress={trocarFoto}
                disabled={salvandoFoto}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: cores.primaria, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 }}>
                {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={18} color="#fff" />}
                <Text style={{ color: '#fff', fontWeight: '700' }}>Adicionar foto {pet.sexo === 'femea' ? 'da' : 'do'} {pet.nome}</Text>
              </Pressable>
            </LinearGradient>
          )}
          {pet.foto && ajuste && (
            <>
              <View pointerEvents="none" style={{ position: 'absolute', top: topo + 64, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 }}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>Arraste para posicionar</Text>
              </View>
              <View style={{ position: 'absolute', left: 16, right: 16, bottom: 32, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {botaoFoto('remove', () => zoom(-0.2), 'Diminuir zoom', ajuste.zoom <= 1)}
                {botaoFoto('add', () => zoom(0.2), 'Aumentar zoom', ajuste.zoom >= ZOOM_MAX)}
                {botaoFoto('refresh', () => setAjuste(AJUSTE_PADRAO), 'Centralizar')}
                <View style={{ flex: 1 }} />
                {botaoFoto('close', () => setAjuste(null), 'Cancelar ajuste')}
                <Pressable
                  onPress={salvarAjuste}
                  disabled={salvandoFoto}
                  accessibilityLabel="Salvar ajuste"
                  style={{ height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: cores.primaria, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="checkmark" size={20} color="#fff" />}
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Salvar</Text>
                </Pressable>
              </View>
            </>
          )}
          {pet.foto && !ajuste && (
            <View style={{ position: 'absolute', right: 16, bottom: 32, flexDirection: 'row', gap: 10 }}>
              {botaoFoto('expand', () => setAjuste(pet.fotoAjuste ?? AJUSTE_PADRAO), 'Ajustar foto')}
              <Pressable
                onPress={removerFoto}
                accessibilityLabel="Remover foto"
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="trash-outline" size={20} color={cores.perigo} />
              </Pressable>
              <Pressable
                onPress={trocarFoto}
                disabled={salvandoFoto}
                accessibilityLabel="Trocar foto"
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center' }}>
                {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={20} color="#fff" />}
              </Pressable>
            </View>
          )}
          <View style={{ position: 'absolute', top: topo + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
            {botaoTopo('arrow-back', () => (router.canGoBack() ? router.back() : router.replace('/')))}
            {botaoTopo('pencil', () => router.push({ pathname: '/pet/novo', params: { id: pet.id } }))}
          </View>
        </View>

        <View style={{ padding: 20, gap: 18, marginTop: -20, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
              <Ionicons name={pet.sexo === 'macho' ? 'male' : 'female'} size={22} color={pet.sexo === 'macho' ? cores.azul : '#E0559B'} />
            </View>
            <Texto suave>
              {pet.raca} · {pet.idadeAnos || '< 1'} {pet.idadeAnos === 1 ? 'ano' : 'anos'} · {pet.pesoKg} kg
            </Texto>
          </View>

          <FichaPet pet={pet} />

          {pet.contatoVeterinario ? (
            <View style={{ gap: 4 }}>
              <Subtitulo>Veterinário</Subtitulo>
              <Texto suave>{pet.contatoVeterinario}</Texto>
            </View>
          ) : null}

          <Botao titulo="Editar perfil" variante="secundario" onPress={() => router.push({ pathname: '/pet/novo', params: { id: pet.id } })} />
          <Link onPress={excluir} cor={cores.perigo}>
            Excluir pet
          </Link>
        </View>
      </ScrollView>
    </View>
  );
}
