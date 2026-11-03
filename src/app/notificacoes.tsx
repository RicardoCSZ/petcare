import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { VISUAL_NOTIFICACAO, marcarLida, marcarTodasLidas, watchNotificacoes, type Notificacao } from '@/lib/notificacoes';

type Filtro = 'todas' | 'naoLidas';

const DIA = 86_400_000;

/** "agora", "5 min", "3 h", "ontem", "12/10". */
function quando(n: Notificacao, agora: number) {
  const t = n.criadoEm?.toMillis();
  if (!t) return 'agora';
  const min = Math.floor((agora - t) / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h`;
  return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function grupo(n: Notificacao, agora: number) {
  const t = n.criadoEm?.toMillis() ?? agora;
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  if (t >= hoje.getTime()) return 'Hoje';
  if (t >= hoje.getTime() - DIA) return 'Ontem';
  if (t >= hoje.getTime() - 6 * DIA) return 'Esta semana';
  return 'Anteriores';
}

/** Central de notificações: os mesmos avisos que chegam por push, com lida / não lida. */
export default function Notificacoes() {
  const { user, loading } = useAuth();
  const lista = useWatch(watchNotificacoes, user ? [user.uid] : null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [agora] = useState(() => Date.now());
  if (!loading && !user) return <Redirect href="/" />;
  if (!lista) return <Carregando />;

  const naoLidas = lista.filter((n) => !n.lida).length;
  const visiveis = filtro === 'naoLidas' ? lista.filter((n) => !n.lida) : lista;
  const grupos: { titulo: string; itens: Notificacao[] }[] = [];
  for (const n of visiveis) {
    const g = grupo(n, agora);
    const atual = grupos.find((x) => x.titulo === g);
    if (atual) atual.itens.push(n);
    else grupos.push({ titulo: g, itens: [n] });
  }

  function abrir(n: Notificacao) {
    if (!n.lida) void marcarLida(n.id).catch(() => {});
    router.push(n.url as Href);
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {(
          [
            { valor: 'todas', rotulo: 'Todas' },
            { valor: 'naoLidas', rotulo: `Não lidas${naoLidas ? ` (${naoLidas})` : ''}` },
          ] as const
        ).map((f) => {
          const sel = filtro === f.valor;
          return (
            <Pressable
              key={f.valor}
              onPress={() => setFiltro(f.valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: sel }}
              style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: sel ? cores.primaria : cores.borda, backgroundColor: sel ? cores.primaria : '#fff' }}>
              <Text style={{ fontWeight: '700', color: sel ? '#fff' : cores.texto }}>{f.rotulo}</Text>
            </Pressable>
          );
        })}
        <View style={{ flex: 1 }} />
        {naoLidas > 0 && (
          <Pressable onPress={() => marcarTodasLidas(lista).catch(() => {})} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13 }}>Marcar todas como lidas</Text>
          </Pressable>
        )}
      </View>

      {visiveis.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48, paddingHorizontal: 16 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="notifications-outline" size={40} color={cores.primaria} />
          </View>
          <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }}>{filtro === 'naoLidas' ? 'Tudo lido por aqui' : 'Nenhuma notificação ainda'}</Text>
          <Texto suave centro>
            Pedidos, etapas do serviço, check-in, fotos, mensagens e avaliações aparecem aqui.
          </Texto>
        </View>
      ) : (
        grupos.map((g) => (
          <View key={g.titulo} style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase' }}>{g.titulo}</Text>
            <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
              {g.itens.map((n, i) => {
                const v = VISUAL_NOTIFICACAO[n.tipo] ?? VISUAL_NOTIFICACAO.status;
                return (
                  <Pressable
                    key={n.id}
                    onPress={() => abrir(n)}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.lida ? '' : 'Não lida. '}${n.titulo}. ${n.corpo}`}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      gap: 12,
                      padding: 14,
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: cores.borda,
                      backgroundColor: pressed ? cores.fundo : n.lida ? '#fff' : '#F3FAF6',
                    })}>
                    <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: v.fundo, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={v.icone} size={20} color={v.cor} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ flex: 1, fontWeight: n.lida ? '600' : '800', color: cores.texto }} numberOfLines={1}>
                          {n.titulo}
                        </Text>
                        <Text style={{ fontSize: 12, color: n.lida ? cores.textoSuave : cores.primaria, fontWeight: n.lida ? '400' : '700' }}>{quando(n, agora)}</Text>
                      </View>
                      <Text style={{ color: cores.textoSuave, lineHeight: 19 }} numberOfLines={2}>
                        {n.corpo}
                      </Text>
                    </View>
                    {!n.lida && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: cores.primaria, alignSelf: 'center' }} />}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
    </Tela>
  );
}
