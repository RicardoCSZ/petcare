import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useMenuVisivel } from '@/components/contexto-menu';
import { tituloPedido } from '@/components/cartao-pedido';
import { Carregando, Texto, cores, raio, useOffsetTeclado } from '@/components/ui';
import { FotoPet, SeloStatus } from '@/components/visual';
import { AvatarOnline } from '@/components/online';
import { useOnline } from '@/lib/online';
import { useAuth } from '@/context/AuthContext';
import { watchPedido, watchPerfil } from '@/lib/api';
import { enviarMensagem, marcarLida, naoLida, outroParticipante, watchConversa, watchMensagens, type Mensagem } from '@/lib/chat';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { AVISO_CONTATO_EXTERNO, pareceContatoExterno } from '@/lib/contato-externo';
import { confirm, notify } from '@/lib/notify';
import { padraoDo, preencher, watchRespostas } from '@/lib/respostas';

const horaMsg = (m: Mensagem) => m.criadoEm?.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ?? '';
const diaMsg = (m: Mensagem) => {
  const d = m.criadoEm?.toDate();
  if (!d) return 'Hoje';
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === hoje.toDateString()) return 'Hoje';
  if (d.toDateString() === ontem.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
};

const FUNDO_CHAT = '#EEF4F1';

/** Até 5 minutos entre duas mensagens: ficam agrupadas. */
const perto = (a: Mensagem, b: Mensagem) => Math.abs((b.criadoEm?.toMillis() ?? Date.now()) - (a.criadoEm?.toMillis() ?? Date.now())) < 5 * 60_000;


/** Conversa em tempo real entre tutor e prestador. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, perfil } = useAuth();
  const menu = useMenuVisivel();
  const offsetTeclado = useOffsetTeclado();
  const conversa = useWatch(watchConversa, [id]);
  const mensagens = useWatch(watchMensagens, conversa ? [id] : null);
  const outroId = conversa && user ? outroParticipante(conversa, user.uid) : '';
  const outro = useWatch(watchPerfil, outroId ? [outroId] : null);
  const outroOnline = useOnline(outroId);
  const pedidoConversa = useWatch(watchPedido, conversa ? [conversa.pedidoId] : null);
  const minhasRespostas = useWatch(watchRespostas, user ? [user.uid] : null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const rolagem = useRef<ScrollView>(null);

  // Abriu ou chegou mensagem nova do outro: marca como lida.
  const precisaMarcar = !!conversa && !!user && naoLida(conversa, user.uid);
  useEffect(() => {
    if (precisaMarcar && user) marcarLida(id, user.uid).catch(() => {});
  }, [precisaMarcar, id, user]);

  if (conversa === undefined || !user) return <Carregando />;
  if (!conversa) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Texto suave>Conversa não encontrada.</Texto>
      </View>
    );
  }

  const nome = outro?.nome ?? conversa.info[outroId]?.nome ?? '';

  async function enviar() {
    const t = texto.trim();
    if (!t || enviando) return;
    if (pareceContatoExterno(t) && !(await confirm('Fique pelo app 🐾', AVISO_CONTATO_EXTERNO, 'Enviar mesmo assim'))) return;
    setEnviando(true);
    setTexto('');
    try {
      await enviarMensagem(conversa!, user!.uid, t, perfil?.nome);
    } catch {
      setTexto(t);
      notify('Erro', 'Não foi possível enviar a mensagem.');
    } finally {
      setEnviando(false);
    }
  }

  const pedido = pedidoConversa;
  // Até quando a outra pessoa leu: mensagens minhas até aqui ganham ✓✓.
  const lidoOutro = conversa.lidoEm?.[outroId]?.toMillis() ?? 0;
  // Respostas rápidas do usuário (ou as padrão), com os dados desta conversa.
  const sugestoes = (minhasRespostas ?? padraoDo(perfil?.papel)).map((r) =>
    preencher(r, {
      nome: nome.split(' ')[0],
      pet: pedido?.pet.nome,
      data: pedido?.agendadoPara.toDate().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }),
      horario: pedido?.agendadoPara.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    }),
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: FUNDO_CHAT }} edges={menu ? [] : ['bottom']}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable
              onPress={() => outro?.papel === 'prestador' && router.push(`/prestador-perfil/${outroId}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)', borderRadius: 22 }}>
                <AvatarOnline uid={outroId} foto={outro?.foto} nome={nome} tamanho={38} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text numberOfLines={1} style={{ fontWeight: '800', fontSize: 17, color: '#fff' }}>
                  {nome}
                </Text>
                <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)' }}>
                  {outroOnline ? '● Online agora' : outro?.papel === 'prestador' ? `Prestador${outro.verificado ? ' · verificado' : ''}` : 'Tutor'}
                </Text>
              </View>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={() => router.push(`/pedido/${conversa.pedidoId}`)}
              hitSlop={10}
              accessibilityLabel="Ver pedido"
              style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="paw" size={18} color="#fff" />
            </Pressable>
          ),
        }}
      />

      {/* Pedido desta conversa */}
      {pedido && (
        <Pressable
          onPress={() => router.push(`/pedido/${pedido.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`Ver pedido: ${tituloPedido(pedido)}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginHorizontal: 16,
            marginTop: 12,
            padding: 10,
            backgroundColor: pressed ? cores.fundo : '#fff',
            borderRadius: raio.g,
            borderWidth: 1,
            borderColor: cores.borda,
          })}>
          <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={40} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontWeight: '700', color: cores.texto }}>
              {tituloPedido(pedido)}
            </Text>
            <Text style={{ fontSize: 12, color: cores.textoSuave }}>{dataHora(pedido.agendadoPara)}</Text>
          </View>
          <SeloStatus status={pedido.status} />
          <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
        </Pressable>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={offsetTeclado}>
        <ScrollView
          ref={rolagem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, flexGrow: 1, justifyContent: 'flex-end' }}
          onContentSizeChange={() => rolagem.current?.scrollToEnd({ animated: false })}
          keyboardShouldPersistTaps="handled">
          {!mensagens ? null : mensagens.length === 0 ? (
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
              <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="chatbubble-ellipses" size={34} color={cores.primaria} />
              </View>
              <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 16 }}>Comece a conversa</Text>
              <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>
                Combine os detalhes do serviço por aqui.{'\n'}Endereço e telefone aparecem no pedido depois do aceite.
              </Text>
            </View>
          ) : (
            mensagens.map((m, i) => {
              const minha = m.remetenteId === user.uid;
              const anterior = mensagens[i - 1];
              const proxima = mensagens[i + 1];
              const novoDia = i === 0 || diaMsg(anterior) !== diaMsg(m);
              // Mensagens seguidas da mesma pessoa (até 5 min) ficam juntas, com a "ponta" só na última.
              const juntoAnterior = !novoDia && anterior?.remetenteId === m.remetenteId && perto(anterior, m);
              const juntoProxima = !!proxima && proxima.remetenteId === m.remetenteId && perto(m, proxima) && diaMsg(proxima) === diaMsg(m);
              const lida = minha && (m.criadoEm?.toMillis() ?? Infinity) <= lidoOutro;
              return (
                <View key={m.id} style={{ marginTop: juntoAnterior ? 2 : 8 }}>
                  {novoDia && (
                    <Text
                      style={{
                        alignSelf: 'center',
                        fontSize: 12,
                        fontWeight: '600',
                        color: cores.textoSuave,
                        backgroundColor: '#fff',
                        paddingHorizontal: 12,
                        paddingVertical: 4,
                        borderRadius: 999,
                        marginVertical: 8,
                        overflow: 'hidden',
                      }}>
                      {diaMsg(m)}
                    </Text>
                  )}
                  <View
                    style={{
                      alignSelf: minha ? 'flex-end' : 'flex-start',
                      maxWidth: '82%',
                      backgroundColor: minha ? cores.primaria : '#fff',
                      borderRadius: 18,
                      borderBottomRightRadius: minha && !juntoProxima ? 4 : 18,
                      borderBottomLeftRadius: !minha && !juntoProxima ? 4 : 18,
                      paddingHorizontal: 13,
                      paddingVertical: 8,
                      shadowColor: '#000',
                      shadowOpacity: 0.05,
                      shadowRadius: 4,
                      shadowOffset: { width: 0, height: 1 },
                      elevation: 1,
                    }}>
                    <Text style={{ color: minha ? '#fff' : cores.texto, fontSize: 15, lineHeight: 21 }}>{m.texto}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-end', marginTop: 2 }}>
                      <Text style={{ color: minha ? 'rgba(255,255,255,0.8)' : cores.textoSuave, fontSize: 11 }}>{horaMsg(m)}</Text>
                      {minha && (
                        <Ionicons
                          name={lida ? 'checkmark-done' : 'checkmark'}
                          size={14}
                          color={lida ? '#A7E3FF' : 'rgba(255,255,255,0.8)'}
                          accessibilityLabel={lida ? 'Lida' : 'Enviada'}
                        />
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Respostas rápidas (só com o campo vazio) */}
        {!texto && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>
            {sugestoes.map((s, i) => (
              <Pressable
                key={`${i}-${s}`}
                onPress={() => setTexto(s)}
                style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: cores.primaria, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, maxWidth: 260 }}>
                <Text numberOfLines={1} style={{ color: cores.primaria, fontWeight: '600', fontSize: 13 }}>
                  {s}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => router.push('/respostas-rapidas')}
              accessibilityLabel="Editar respostas rápidas"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Ionicons name="create-outline" size={14} color={cores.textoSuave} />
              <Text style={{ color: cores.textoSuave, fontWeight: '600', fontSize: 13 }}>Editar</Text>
            </Pressable>
          </ScrollView>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: cores.borda }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="Escreva uma mensagem"
            placeholderTextColor={cores.textoSuave}
            multiline
            maxLength={2000}
            onKeyPress={(e) => {
              // Web: Enter envia, Shift+Enter quebra linha.
              const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
              if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                (e as unknown as { preventDefault: () => void }).preventDefault();
                enviar();
              }
            }}
            style={
              {
                flex: 1,
                minHeight: 44,
                maxHeight: 120,
                backgroundColor: cores.fundo,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: cores.borda,
                paddingHorizontal: 16,
                paddingVertical: 11,
                fontSize: 15,
                color: cores.texto,
                outlineStyle: 'none',
              } as object
            }
            accessibilityLabel="Mensagem"
          />
          <Pressable
            onPress={enviar}
            disabled={!texto.trim() || enviando}
            accessibilityLabel="Enviar"
            style={({ pressed }) => ({
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: texto.trim() ? cores.primaria : cores.borda,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}>
            <Ionicons name="send" size={19} color="#fff" style={{ marginLeft: 2 }} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
