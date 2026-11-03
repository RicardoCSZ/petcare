import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Chips, Erro, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import {
  ASSUNTOS,
  MAX_ASSUNTO,
  MAX_MENSAGEM,
  PRAZO_RESPOSTA,
  STATUS_CHAMADO,
  abrirChamado,
  watchMeusChamados,
  type AssuntoChamado,
} from '@/lib/suporte';

/** Fale com a gente: abrir um chamado e acompanhar as respostas da equipe. */
export default function Suporte() {
  const { user, perfil, loading } = useAuth();
  const chamados = useWatch(watchMeusChamados, user ? [user.uid] : null);
  const [novo, setNovo] = useState(false);
  const [categoria, setCategoria] = useState<AssuntoChamado>('pedido');
  const [assunto, setAssunto] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!loading && !user) return <Redirect href="/" />;
  if (!chamados || !perfil) return <Carregando />;
  const mostrarForm = novo || chamados.length === 0;

  async function enviar() {
    setErro('');
    if (assunto.trim().length < 3) return setErro('Escreva o assunto.');
    if (texto.trim().length < 10) return setErro('Conte um pouco mais (pelo menos 10 letras).');
    setEnviando(true);
    try {
      const id = await abrirChamado(perfil!, categoria, assunto, texto);
      setNovo(false);
      setAssunto('');
      setTexto('');
      router.push(`/suporte/${id}`);
    } catch {
      setErro('Não foi possível enviar. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: cores.azulClaro, borderRadius: raio.g, padding: 14 }}>
        <Ionicons name="help-buoy" size={28} color={cores.azul} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Fale com a gente</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 13, lineHeight: 18 }}>
            Respondemos {PRAZO_RESPOSTA}. Você recebe uma notificação quando a equipe responder.
          </Text>
        </View>
      </View>

      {mostrarForm ? (
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 12 }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Novo chamado</Text>
          <Chips valor={categoria} onChange={setCategoria} opcoes={ASSUNTOS} />
          <Campo rotulo="Assunto" value={assunto} onChangeText={setAssunto} maxLength={MAX_ASSUNTO} placeholder="Ex.: Prestador não apareceu" />
          <Campo
            rotulo="Mensagem"
            value={texto}
            onChangeText={setTexto}
            multiline
            maxLength={MAX_MENSAGEM}
            placeholder="Conte o que aconteceu. Se for sobre um pedido, diga o dia e o pet."
          />
          <Erro>{erro}</Erro>
          <Botao titulo="Enviar" carregando={enviando} onPress={enviar} />
          {chamados.length > 0 && <Botao titulo="Cancelar" variante="claro" onPress={() => setNovo(false)} />}
        </View>
      ) : (
        <Botao titulo="Abrir novo chamado" icone={<Ionicons name="add" size={20} color="#fff" />} onPress={() => setNovo(true)} />
      )}

      {chamados.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase' }}>Seus chamados</Text>
          <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
            {chamados.map((c, i) => {
              const st = STATUS_CHAMADO[c.status];
              const novaResposta = c.status === 'respondido';
              return (
                <Pressable
                  key={c.id}
                  onPress={() => router.push(`/suporte/${c.id}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ padding: 14, gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda, backgroundColor: pressed ? cores.fundo : '#fff' })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, fontWeight: novaResposta ? '800' : '700', color: cores.texto }} numberOfLines={1}>
                      {c.assunto}
                    </Text>
                    <View style={{ backgroundColor: st.fundo, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                      <Text style={{ color: st.cor, fontSize: 11, fontWeight: '800' }}>{st.rotulo}</Text>
                    </View>
                  </View>
                  <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
                    {c.ultimoDe === 'equipe' ? 'Equipe: ' : 'Você: '}
                    {c.ultimaMensagem}
                  </Text>
                  <Texto suave tamanho={12}>
                    {c.atualizadoEm ? dataHora(c.atualizadoEm) : 'agora'}
                  </Texto>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </Tela>
  );
}
