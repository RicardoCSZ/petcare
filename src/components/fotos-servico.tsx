import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IMAGEM_SERVICO, MAX_FOTO, STATUS_COM_FOTO, enviarFoto, excluirFoto, watchFotos, type FotoServico } from '@/lib/fotos';
import { useWatch } from '@/lib/hooks';
import { escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';
import type { Pedido } from '@/lib/types';

import { Botao, Cartao, Subtitulo, Texto, cores } from './ui';

const horaFoto = (f: FotoServico) => f.criadoEm?.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ?? '';

/** "Fotos do passeio" no pedido: galeria para os dois; envio para o prestador com o serviço ativo. */
export function FotosServico({ pedido, uid }: { pedido: Pedido; uid: string }) {
  const fotos = useWatch(watchFotos, [pedido.id]);
  const [aberta, setAberta] = useState<number | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [legenda, setLegenda] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const souPrestador = uid === pedido.prestadorId;
  const ativo = STATUS_COM_FOTO.includes(pedido.status);
  const podeEnviar = souPrestador && ativo;
  // Aceito / a caminho: ainda não está com o pet, então só avisa quando as fotos liberam.
  const antes = pedido.status === 'aceito' || pedido.status === 'a_caminho';
  const titulo = pedido.tipo === 'passeio' ? 'Fotos do passeio' : 'Fotos do serviço';
  const momento = pedido.tipo === 'passeio' ? 'o passeio começar' : pedido.tipo === 'petsitter' ? 'o atendimento começar' : 'o pet for buscado';

  // Sem fotos e sem possibilidade de ter (ex.: aguardando ou cancelado): não mostra nada.
  if (!fotos || (fotos.length === 0 && !ativo && !antes)) return null;

  async function escolher() {
    const origem = await perguntarOrigem('Foto de ' + pedido.pet.nome);
    if (!origem) return;
    setOcupado(true);
    try {
      const img = await escolherImagem(origem, IMAGEM_SERVICO);
      if (!img) return;
      if (img.length > MAX_FOTO) return notify('Foto grande demais', 'Tente outra foto.');
      setLegenda('');
      setPrevia(img);
    } catch {
      notify('Erro', 'Não foi possível usar essa foto.');
    } finally {
      setOcupado(false);
    }
  }

  async function enviar() {
    if (!previa) return;
    setOcupado(true);
    try {
      await enviarFoto(pedido, uid, previa, legenda);
      setPrevia(null);
    } catch {
      notify('Erro', 'Não foi possível enviar a foto.');
    } finally {
      setOcupado(false);
    }
  }

  const atual = aberta != null ? fotos[aberta] : null;

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Subtitulo>
          {titulo}
          {fotos.length ? ` (${fotos.length})` : ''}
        </Subtitulo>
        {podeEnviar && fotos.length > 0 && (
          <Pressable onPress={escolher} disabled={ocupado} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="camera" size={18} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Nova foto</Text>
          </Pressable>
        )}
      </View>

      {fotos.length === 0 ? (
        podeEnviar ? (
          <Botao
            titulo={`Enviar foto de ${pedido.pet.nome}`}
            carregando={ocupado}
            icone={<Ionicons name="camera" size={18} color="#fff" />}
            onPress={escolher}
          />
        ) : antes ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="camera-outline" size={18} color={cores.textoSuave} />
            <View style={{ flex: 1 }}>
              <Texto suave tamanho={13}>
                {souPrestador ? `Você poderá enviar fotos quando ${momento}.` : `As fotos de ${pedido.pet.nome} aparecem aqui quando ${momento}.`}
              </Texto>
            </View>
          </View>
        ) : (
          <Texto suave tamanho={13}>
            As fotos que {pedido.prestadorNome.split(' ')[0]} enviar durante o serviço aparecem aqui.
          </Texto>
        )
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {fotos.map((f, i) => (
            <Pressable key={f.id} onPress={() => setAberta(i)} accessibilityLabel={`Foto ${i + 1}${f.legenda ? `: ${f.legenda}` : ''}`}>
              <Image source={{ uri: f.imagem }} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: cores.primariaClara }} />
              <Text style={{ position: 'absolute', bottom: 4, right: 6, color: '#fff', fontSize: 11, fontWeight: '700', textShadowColor: '#000', textShadowRadius: 3 }}>
                {horaFoto(f)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Tela cheia */}
      <Modal visible={!!atual} transparent animationType="fade" onRequestClose={() => setAberta(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
          {atual && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 }}>
                <Text style={{ color: '#fff' }}>
                  {(aberta ?? 0) + 1} de {fotos.length} · {horaFoto(atual)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 18 }}>
                  {podeEnviar && atual.autorId === uid && (
                    <Pressable
                      accessibilityLabel="Apagar foto"
                      onPress={async () => {
                        if (!(await confirm('Apagar foto', 'Apagar esta foto?', 'Apagar'))) return;
                        await excluirFoto(pedido.id, atual.id).catch(() => notify('Erro', 'Não foi possível apagar.'));
                        setAberta(null);
                      }}>
                      <Ionicons name="trash-outline" size={24} color="#fff" />
                    </Pressable>
                  )}
                  <Pressable onPress={() => setAberta(null)} accessibilityLabel="Fechar">
                    <Ionicons name="close" size={28} color="#fff" />
                  </Pressable>
                </View>
              </View>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Image source={{ uri: atual.imagem }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                {aberta! > 0 && (
                  <Pressable onPress={() => setAberta(aberta! - 1)} style={{ position: 'absolute', left: 8, padding: 8 }} accessibilityLabel="Foto anterior">
                    <Ionicons name="chevron-back-circle" size={40} color="rgba(255,255,255,0.85)" />
                  </Pressable>
                )}
                {aberta! < fotos.length - 1 && (
                  <Pressable onPress={() => setAberta(aberta! + 1)} style={{ position: 'absolute', right: 8, padding: 8 }} accessibilityLabel="Próxima foto">
                    <Ionicons name="chevron-forward-circle" size={40} color="rgba(255,255,255,0.85)" />
                  </Pressable>
                )}
              </View>
              {atual.legenda ? <Text style={{ color: '#fff', fontSize: 16, padding: 16, textAlign: 'center' }}>{atual.legenda}</Text> : null}
            </>
          )}
        </SafeAreaView>
      </Modal>

      {/* Prévia antes de enviar */}
      <Modal visible={!!previa} transparent animationType="slide" onRequestClose={() => setPrevia(null)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' }}>
            <Subtitulo>Enviar para {pedido.tutorNome.split(' ')[0]}</Subtitulo>
            {previa && <Image source={{ uri: previa }} style={{ width: '100%', height: 280, borderRadius: 14 }} resizeMode="cover" />}
            <TextInput
              value={legenda}
              onChangeText={setLegenda}
              placeholder={`Legenda (opcional) — ex.: ${pedido.pet.nome} curtindo o parque`}
              placeholderTextColor={cores.textoSuave}
              maxLength={200}
              style={{ borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 12, fontSize: 15, color: cores.texto }}
            />
            {ocupado ? <ActivityIndicator color={cores.primaria} /> : null}
            <Botao titulo="Enviar foto" carregando={ocupado} onPress={enviar} />
            <Botao titulo="Cancelar" variante="claro" onPress={() => setPrevia(null)} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Cartao>
  );
}
