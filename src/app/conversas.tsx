import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar, Carregando, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPerfil } from '@/lib/api';
import { naoLida, outroParticipante, watchConversas, type Conversa } from '@/lib/chat';
import { useWatch } from '@/lib/hooks';

function quando(c: Conversa) {
  const d = c.atualizadoEm?.toDate();
  if (!d) return '';
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function Linha({ c, uid }: { c: Conversa; uid: string }) {
  const outroId = outroParticipante(c, uid);
  const outro = useWatch(watchPerfil, [outroId]);
  const nome = outro?.nome ?? c.info[outroId]?.nome ?? '';
  const nova = naoLida(c, uid);
  return (
    <Pressable
      onPress={() => router.push(`/chat/${c.id}`)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <Avatar foto={outro?.foto} nome={nome} tamanho={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 16 }}>{nome}</Text>
          <Text style={{ color: nova ? cores.primaria : cores.textoSuave, fontSize: 12, fontWeight: nova ? '700' : '400' }}>{quando(c)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: nova ? cores.texto : cores.textoSuave, fontWeight: nova ? '600' : '400' }}>
            {c.ultimoRemetente === uid ? 'Você: ' : ''}
            {c.ultimaMensagem ?? 'Diga olá 👋'}
          </Text>
          {nova && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cores.primaria }} />}
        </View>
      </View>
    </Pressable>
  );
}

/** Conversas do usuário (tutor ou prestador), mais recentes primeiro. */
export default function Conversas() {
  const { user } = useAuth();
  const conversas = useWatch(watchConversas, user ? [user.uid] : null);
  if (!conversas || !user) return <Carregando />;

  return (
    <Tela>
      {conversas.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 48 }}>
          <Ionicons name="chatbubbles-outline" size={56} color={cores.borda} />
          <Texto suave centro>
            Nenhuma conversa ainda.{'\n'}Ela começa quando um pedido é feito.
          </Texto>
        </View>
      ) : (
        <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 14 }}>
          {conversas.map((c, i) => (
            <View key={c.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda }}>
              <Linha c={c} uid={user.uid} />
            </View>
          ))}
        </View>
      )}
    </Tela>
  );
}
