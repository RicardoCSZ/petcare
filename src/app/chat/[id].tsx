import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useMenuVisivel } from '@/components/contexto-menu';
import { Avatar, Carregando, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPerfil } from '@/lib/api';
import { enviarMensagem, marcarLida, naoLida, outroParticipante, watchConversa, watchMensagens, type Mensagem } from '@/lib/chat';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';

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

/** Conversa em tempo real entre tutor e prestador. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, perfil } = useAuth();
  const menu = useMenuVisivel();
  const conversa = useWatch(watchConversa, [id]);
  const mensagens = useWatch(watchMensagens, conversa ? [id] : null);
  const outroId = conversa && user ? outroParticipante(conversa, user.uid) : '';
  const outro = useWatch(watchPerfil, outroId ? [outroId] : null);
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={menu ? [] : ['bottom']}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable
              onPress={() => outro?.papel === 'prestador' && router.push(`/prestador-perfil/${outroId}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar foto={outro?.foto} nome={nome} tamanho={34} />
              <View>
                <Text style={{ fontWeight: '700', fontSize: 16, color: cores.texto }}>{nome}</Text>
                <Text style={{ fontSize: 12, color: cores.textoSuave }}>{outro?.papel === 'prestador' ? 'Prestador' : 'Tutor'}</Text>
              </View>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={() => router.push(`/pedido/${conversa.pedidoId}`)} hitSlop={10} style={{ paddingHorizontal: 8 }} accessibilityLabel="Ver pedido">
              <Ionicons name="paw-outline" size={22} color={cores.primaria} />
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView
          ref={rolagem}
          contentContainerStyle={{ padding: 16, gap: 6, flexGrow: 1, justifyContent: 'flex-end' }}
          onContentSizeChange={() => rolagem.current?.scrollToEnd({ animated: false })}
          keyboardShouldPersistTaps="handled">
          {!mensagens ? null : mensagens.length === 0 ? (
            <Texto suave centro>
              Combine os detalhes do serviço por aqui.{'\n'}Endereço e telefone aparecem no pedido depois do aceite.
            </Texto>
          ) : (
            mensagens.map((m, i) => {
              const minha = m.remetenteId === user.uid;
              const novoDia = i === 0 || diaMsg(mensagens[i - 1]) !== diaMsg(m);
              return (
                <View key={m.id}>
                  {novoDia && (
                    <Text style={{ alignSelf: 'center', fontSize: 12, color: cores.textoSuave, backgroundColor: '#EEF1F0', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, marginVertical: 8 }}>
                      {diaMsg(m)}
                    </Text>
                  )}
                  <View
                    style={{
                      alignSelf: minha ? 'flex-end' : 'flex-start',
                      maxWidth: '80%',
                      backgroundColor: minha ? cores.primaria : '#fff',
                      borderWidth: minha ? 0 : 1,
                      borderColor: cores.borda,
                      borderRadius: 16,
                      borderBottomRightRadius: minha ? 4 : 16,
                      borderBottomLeftRadius: minha ? 16 : 4,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}>
                    <Text style={{ color: minha ? '#fff' : cores.texto, fontSize: 15 }}>{m.texto}</Text>
                    <Text style={{ color: minha ? 'rgba(255,255,255,0.75)' : cores.textoSuave, fontSize: 11, alignSelf: 'flex-end', marginTop: 2 }}>
                      {horaMsg(m)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: cores.borda }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="Mensagem"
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
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: texto.trim() ? cores.primaria : cores.borda, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="send" size={20} color="#fff" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
