import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { ASSUNTOS, MAX_MENSAGEM, STATUS_CHAMADO, encerrarChamado, responderChamado, watchChamado, watchMensagensChamado } from '@/lib/suporte';

/** Conversa de um chamado. Quem abriu e a equipe (admin) escrevem; os dois podem encerrar. */
export default function Chamado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, isAdmin, loading } = useAuth();
  const chamado = useWatch(watchChamado, [id]);
  const mensagens = useWatch(watchMensagensChamado, [id]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!loading && !user) return <Redirect href="/" />;
  if (chamado === undefined || !mensagens || !user) return <Carregando />;
  if (!chamado) {
    return (
      <Tela>
        <Texto>Chamado não encontrado.</Texto>
      </Tela>
    );
  }

  const souDono = chamado.uid === user.uid;
  const comoEquipe = isAdmin && !souDono;
  const st = STATUS_CHAMADO[chamado.status];

  async function enviar() {
    if (!texto.trim()) return;
    setEnviando(true);
    try {
      await responderChamado(chamado!, user!.uid, comoEquipe ? 'equipe' : 'usuario', texto);
      setTexto('');
    } catch {
      notify('Erro', 'Não foi possível enviar.');
    } finally {
      setEnviando(false);
    }
  }

  async function encerrar() {
    if (!(await confirm('Encerrar chamado', 'Encerrar este chamado? Você pode reabrir mandando uma nova mensagem.', 'Encerrar'))) return;
    await encerrarChamado(chamado!.id).catch(() => notify('Erro', 'Não foi possível encerrar.'));
  }

  return (
    <Tela
      rodape={
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            multiline
            maxLength={MAX_MENSAGEM}
            placeholder={comoEquipe ? 'Responder como equipe Petrilha' : chamado.status === 'encerrado' ? 'Escreva para reabrir o chamado' : 'Escreva uma mensagem'}
            placeholderTextColor={cores.textoSuave}
            style={{ flex: 1, maxHeight: 120, borderWidth: 1, borderColor: cores.borda, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, color: cores.texto, backgroundColor: '#fff' }}
          />
          <Pressable
            onPress={enviar}
            disabled={enviando || !texto.trim()}
            accessibilityLabel="Enviar"
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center', opacity: enviando || !texto.trim() ? 0.5 : 1 }}>
            <Ionicons name="send" size={18} color="#fff" />
          </Pressable>
        </View>
      }>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: cores.texto }}>{chamado.assunto}</Text>
          <View style={{ backgroundColor: st.fundo, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: st.cor, fontSize: 11, fontWeight: '800' }}>{st.rotulo}</Text>
          </View>
        </View>
        <Texto suave tamanho={13}>
          {ASSUNTOS.find((a) => a.valor === chamado.categoria)?.rotulo ?? 'Outro'}
          {comoEquipe ? ` · ${chamado.nome} (${chamado.papel})` : ''} · aberto em {dataHora(chamado.criadoEm)}
        </Texto>
        {chamado.status !== 'encerrado' && (
          <Pressable onPress={encerrar} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
            <Text style={{ color: cores.textoSuave, fontWeight: '700', fontSize: 13 }}>Encerrar chamado</Text>
          </Pressable>
        )}
      </View>

      <View style={{ gap: 10 }}>
        {mensagens.map((m) => {
          const daEquipe = m.de === 'equipe';
          // Para o usuário, a equipe fica à esquerda; para a equipe, o usuário.
          const minha = comoEquipe ? daEquipe : !daEquipe;
          return (
            <View key={m.id} style={{ alignItems: minha ? 'flex-end' : 'flex-start' }}>
              <View
                style={{
                  maxWidth: '85%',
                  backgroundColor: minha ? cores.primaria : '#fff',
                  borderWidth: minha ? 0 : 1,
                  borderColor: cores.borda,
                  borderRadius: raio.g,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  gap: 2,
                }}>
                {daEquipe && !minha ? <Text style={{ color: cores.azul, fontWeight: '800', fontSize: 12 }}>Equipe Petrilha</Text> : null}
                <Text style={{ color: minha ? '#fff' : cores.texto, lineHeight: 20 }}>{m.texto}</Text>
                <Text style={{ color: minha ? 'rgba(255,255,255,0.8)' : cores.textoSuave, fontSize: 11, alignSelf: 'flex-end' }}>{dataHora(m.criadoEm)}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </Tela>
  );
}
