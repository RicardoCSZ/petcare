import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { ASSUNTOS, watchChamadosAbertos } from '@/lib/suporte';

/** "há 5 min", "há 3 h", "há 2 dias" */
function espera(ms: number) {
  const min = Math.max(1, Math.floor(ms / 60_000));
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.floor(h / 24)} dia${h >= 48 ? 's' : ''}`;
}

/** Fila do suporte: chamados aguardando a equipe, quem espera há mais tempo primeiro. */
export default function AdminSuporte() {
  const { isAdmin, loading } = useAuth();
  const abertos = useWatch(watchChamadosAbertos, isAdmin ? [] : null);
  const [agora] = useState(() => Date.now());

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!abertos) return <Carregando />;

  return (
    <Tela>
      <Texto suave>
        {abertos.length ? `${abertos.length} chamado(s) aguardando resposta.` : 'Nenhum chamado aguardando. 🎉'}
      </Texto>
      {abertos.length > 0 && (
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          {abertos.map((c, i) => {
            const t = c.atualizadoEm?.toMillis() ?? agora;
            const atrasado = agora - t > 24 * 3_600_000;
            return (
              <Pressable
                key={c.id}
                onPress={() => router.push(`/suporte/${c.id}`)}
                accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda, backgroundColor: pressed ? cores.fundo : '#fff' })}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: atrasado ? '#FDECEC' : cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={atrasado ? 'alarm' : 'help-buoy'} size={20} color={atrasado ? cores.perigo : cores.azul} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Text style={{ flex: 1, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
                      {c.assunto}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: atrasado ? cores.perigo : cores.textoSuave }}>{espera(agora - t)}</Text>
                  </View>
                  <Text style={{ fontSize: 13, color: cores.textoSuave }}>
                    {c.nome} · {c.papel} · {ASSUNTOS.find((a) => a.valor === c.categoria)?.rotulo ?? 'Outro'}
                  </Text>
                  <Text style={{ color: cores.texto, fontSize: 13 }} numberOfLines={2}>
                    {c.ultimaMensagem}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </Tela>
  );
}
