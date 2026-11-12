import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { tituloPedido } from '@/components/cartao-pedido';
import { Botao, Carregando, Tela, cores, raio } from '@/components/ui';
import { AvatarOnline } from '@/components/online';
import { useAuth } from '@/context/AuthContext';
import { watchPedido, watchPerfil } from '@/lib/api';
import { naoLida, outroParticipante, watchConversas, type Conversa } from '@/lib/chat';
import { useWatch } from '@/lib/hooks';

function quando(c: Conversa) {
  const d = c.atualizadoEm?.toDate();
  if (!d) return '';
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === ontem.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** A outra pessoa já leu a última mensagem que eu mandei? */
function lidaPeloOutro(c: Conversa, uid: string) {
  const outro = outroParticipante(c, uid);
  const lido = c.lidoEm?.[outro]?.toMillis();
  return c.ultimoRemetente === uid && !!lido && !!c.atualizadoEm && lido >= c.atualizadoEm.toMillis();
}

function CartaoConversa({ c, uid }: { c: Conversa; uid: string }) {
  const outroId = outroParticipante(c, uid);
  const outro = useWatch(watchPerfil, [outroId]);
  const pedido = useWatch(watchPedido, [c.pedidoId]);
  const nome = outro?.nome ?? c.info[outroId]?.nome ?? '';
  const nova = naoLida(c, uid);
  const minha = c.ultimoRemetente === uid;

  return (
    <Pressable
      onPress={() => router.push(`/chat/${c.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Conversa com ${nome}${nova ? ', mensagem nova' : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        backgroundColor: pressed ? cores.fundo : '#fff',
        borderRadius: raio.g,
        borderWidth: 1,
        borderColor: nova ? cores.primaria : cores.borda,
      })}>
      <View style={{ borderWidth: 2.5, borderColor: nova ? cores.primaria : 'transparent', borderRadius: 32, padding: 2 }}>
        <AvatarOnline uid={outroId} foto={outro?.foto} nome={nome} tamanho={52} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontWeight: '800', color: cores.texto, fontSize: 16 }}>
            {nome}
          </Text>
          {outro?.papel && (
            <View style={{ backgroundColor: cores.primariaClara, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: cores.primaria }}>{outro.papel === 'prestador' ? 'Prestador' : 'Tutor'}</Text>
            </View>
          )}
          <Text style={{ marginLeft: 'auto', color: nova ? cores.primaria : cores.textoSuave, fontSize: 12, fontWeight: nova ? '800' : '400' }}>{quando(c)}</Text>
        </View>
        {pedido && (
          <Text numberOfLines={1} style={{ fontSize: 12, color: cores.primaria, fontWeight: '600' }}>
            🐾 {tituloPedido(pedido)}
          </Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {minha && c.ultimaMensagem && (
            <Ionicons name={lidaPeloOutro(c, uid) ? 'checkmark-done' : 'checkmark'} size={15} color={lidaPeloOutro(c, uid) ? cores.azul : cores.textoSuave} />
          )}
          <Text numberOfLines={1} style={{ flex: 1, color: nova ? cores.texto : cores.textoSuave, fontWeight: nova ? '700' : '400' }}>
            {c.ultimaMensagem ?? 'Diga olá 👋'}
          </Text>
          {nova && (
            <View style={{ backgroundColor: cores.primaria, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Nova</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** Conversas do usuário (tutor ou prestador), mais recentes primeiro, com busca e filtro de não lidas. */
export default function Conversas() {
  const { user, perfil } = useAuth();
  const conversas = useWatch(watchConversas, user ? [user.uid] : null);
  const [busca, setBusca] = useState('');
  const [soNovas, setSoNovas] = useState(false);
  if (!conversas || !user) return <Carregando />;

  const novas = conversas.filter((c) => naoLida(c, user.uid)).length;
  const termo = busca.trim().toLowerCase();
  const lista = conversas
    .filter((c) => !soNovas || naoLida(c, user.uid))
    .filter((c) => !termo || (c.info[outroParticipante(c, user.uid)]?.nome ?? '').toLowerCase().includes(termo));

  if (conversas.length === 0) {
    return (
      <Tela>
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 48, paddingHorizontal: 12 }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chatbubbles" size={44} color={cores.primaria} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto }}>Nenhuma conversa ainda</Text>
          <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>
            {perfil?.papel === 'prestador'
              ? 'Quando um tutor fizer um pedido para você, a conversa com ele aparece aqui.'
              : 'A conversa com o prestador começa quando você faz um pedido. Combine os detalhes por aqui.'}
          </Text>
          {perfil?.papel === 'tutor' && <Botao titulo="Pedir um serviço" onPress={() => router.push('/tutor')} />}
        </View>
      </Tela>
    );
  }

  return (
    <Tela>
      {/* Busca */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 999, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 14 }}>
        <Ionicons name="search" size={18} color={cores.textoSuave} />
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome"
          placeholderTextColor={cores.textoSuave}
          accessibilityLabel="Buscar conversa"
          style={{ flex: 1, paddingVertical: 11, fontSize: 15, color: cores.texto, outlineStyle: 'none' } as object}
        />
        {busca ? (
          <Pressable onPress={() => setBusca('')} hitSlop={8} accessibilityLabel="Limpar busca">
            <Ionicons name="close-circle" size={18} color={cores.textoSuave} />
          </Pressable>
        ) : null}
      </View>

      {/* Filtro */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          { valor: false, rotulo: 'Todas' },
          { valor: true, rotulo: novas ? `Não lidas (${novas})` : 'Não lidas' },
        ].map((f) => {
          const ativo = soNovas === f.valor;
          return (
            <Pressable
              key={f.rotulo}
              onPress={() => setSoNovas(f.valor)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: ativo ? cores.primaria : '#fff', borderWidth: 1, borderColor: ativo ? cores.primaria : cores.borda }}>
              <Text style={{ color: ativo ? '#fff' : cores.texto, fontWeight: '700' }}>{f.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>

      {lista.length === 0 ? (
        <Text style={{ color: cores.textoSuave, textAlign: 'center', paddingVertical: 24 }}>
          {soNovas ? 'Tudo lido por aqui. ✨' : 'Nenhuma conversa com esse nome.'}
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {lista.map((c) => (
            <CartaoConversa key={c.id} c={c} uid={user.uid} />
          ))}
        </View>
      )}
    </Tela>
  );
}
