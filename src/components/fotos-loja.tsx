import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IMAGEM_SERVICO, MAX_FOTO, STATUS_FOTO_LOJA, enviarFotoLoja, excluirFotoLoja, watchFotosLoja, type AlvoFotoLoja, type FotoServico } from '@/lib/fotos';
import { useWatch } from '@/lib/hooks';
import { escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';

import { Botao, Cartao, Subtitulo, Texto, cores } from './ui';

const horaFoto = (f: FotoServico) => f.criadoEm?.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ?? '';

/** Antes de o pet chegar na loja: a loja ainda não pode fotografar, mas já mostra onde as fotos vão aparecer. */
const ANTES = ['agendado', 'aguardando', 'aceito', 'a_caminho', 'em_andamento'];

/** "Fotos do serviço" do pet shop: a loja fotografa o pet (ex.: banho pronto) e o tutor vê aqui e recebe um aviso. */
export function FotosLoja({ alvo, uid, souLoja, status, tutorNome }: { alvo: AlvoFotoLoja; uid: string; souLoja: boolean; status: string; tutorNome: string }) {
  const fotos = useWatch(watchFotosLoja, [alvo.colecao, alvo.id]);
  const [aberta, setAberta] = useState<number | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [legenda, setLegenda] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const comPet = (STATUS_FOTO_LOJA as string[]).includes(status);
  const antes = ANTES.includes(status);
  const podeEnviar = souLoja && comPet;
  // No transporte, as fotos do motorista ficam na mesma galeria (o tutor vê todas no pedido); aqui só as da loja.
  const lista = !fotos ? [] : alvo.colecao === 'pedidos' ? fotos.filter((f) => f.autorId === uid) : fotos;

  if (!fotos || (lista.length === 0 && !comPet && !antes)) return null;

  async function escolher() {
    const origem = await perguntarOrigem('Foto de ' + alvo.petNome);
    if (!origem) return;
    setOcupado(true);
    try {
      const img = await escolherImagem(origem, IMAGEM_SERVICO);
      if (!img) return;
      if (img.length > MAX_FOTO) return notify('Foto grande demais', 'Tente outra foto.');
      setLegenda(status === 'pronto_retorno' ? `${alvo.petNome} prontinho! 🐾` : '');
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
      await enviarFotoLoja(alvo, uid, previa, legenda);
      setPrevia(null);
    } catch {
      notify('Erro', 'Não foi possível enviar a foto.');
    } finally {
      setOcupado(false);
    }
  }

  const atual = aberta != null ? lista[aberta] : null;

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Subtitulo>
          Fotos do serviço
          {lista.length ? ` (${lista.length})` : ''}
        </Subtitulo>
        {podeEnviar && lista.length > 0 && (
          <Pressable onPress={escolher} disabled={ocupado} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="camera" size={18} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Nova foto</Text>
          </Pressable>
        )}
      </View>

      {lista.length === 0 ? (
        podeEnviar ? (
          <>
            <Texto suave tamanho={13}>
              {status === 'pronto_retorno'
                ? `Mostre a ${tutorNome.split(' ')[0]} como ${alvo.petNome} ficou. O tutor recebe um aviso.`
                : `Tire fotos de ${alvo.petNome} durante o serviço ou quando terminar. O tutor recebe um aviso.`}
            </Texto>
            <Botao titulo={`Tirar foto de ${alvo.petNome}`} carregando={ocupado} icone={<Ionicons name="camera" size={18} color="#fff" />} onPress={escolher} />
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="camera-outline" size={18} color={cores.textoSuave} />
            <View style={{ flex: 1 }}>
              <Texto suave tamanho={13}>
                {souLoja ? `Você poderá mandar fotos quando ${alvo.petNome} chegar na loja.` : `As fotos que ${alvo.lojaNome} mandar de ${alvo.petNome} aparecem aqui.`}
              </Texto>
            </View>
          </View>
        )
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {lista.map((f, i) => (
            <Pressable key={f.id} onPress={() => setAberta(i)} accessibilityLabel={`Foto ${i + 1}${f.legenda ? `: ${f.legenda}` : ''}`}>
              <Image source={{ uri: f.imagem }} style={{ width: 110, height: 110, borderRadius: 12, backgroundColor: cores.primariaClara }} />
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
                  {(aberta ?? 0) + 1} de {lista.length} · {horaFoto(atual)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 18 }}>
                  {podeEnviar && atual.autorId === uid && (
                    <Pressable
                      accessibilityLabel="Apagar foto"
                      onPress={async () => {
                        if (!(await confirm('Apagar foto', 'Apagar esta foto?', 'Apagar'))) return;
                        await excluirFotoLoja(alvo.colecao, alvo.id, atual.id).catch(() => notify('Erro', 'Não foi possível apagar.'));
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
                {aberta! < lista.length - 1 && (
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
            <Subtitulo>Enviar para {tutorNome.split(' ')[0]}</Subtitulo>
            {previa && <Image source={{ uri: previa }} style={{ width: '100%', height: 280, borderRadius: 14 }} resizeMode="cover" />}
            <TextInput
              value={legenda}
              onChangeText={setLegenda}
              placeholder={`Legenda (opcional) — ex.: ${alvo.petNome} cheiroso depois do banho`}
              placeholderTextColor={cores.textoSuave}
              maxLength={200}
              style={{ borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 12, fontSize: 15, color: cores.texto }}
            />
            <Botao titulo="Enviar foto" carregando={ocupado} onPress={enviar} />
            <Botao titulo="Cancelar" variante="claro" onPress={() => setPrevia(null)} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Cartao>
  );
}
