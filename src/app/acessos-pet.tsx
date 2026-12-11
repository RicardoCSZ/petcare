import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchAcessos, type AcessoPet } from '@/lib/acessos';
import { useWatch } from '@/lib/hooks';

const diaTexto = (dia: string) => {
  const d = new Date(Number(dia.slice(0, 4)), Number(dia.slice(4, 6)) - 1, Number(dia.slice(6, 8)));
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
};

/** Quem viu a ficha dos meus pets: prestadores dos pedidos e co-tutores, por dia. */
export default function AcessosPet() {
  const { petId } = useLocalSearchParams<{ petId?: string }>();
  const { user } = useAuth();
  const todos = useWatch(watchAcessos, user ? [user.uid] : null);
  const [soEste, setSoEste] = useState(!!petId);

  if (!todos) return <Carregando />;
  const lista = soEste && petId ? todos.filter((a) => a.petId === petId) : todos;
  const nomePet = todos.find((a) => a.petId === petId)?.petNome;
  const grupos: { dia: string; itens: AcessoPet[] }[] = [];
  for (const a of lista) {
    const g = grupos[grupos.length - 1];
    if (g?.dia === a.dia) g.itens.push(a);
    else grupos.push({ dia: a.dia, itens: [a] });
  }

  return (
    <Tela>
      <Texto suave tamanho={13}>
        Toda vez que um prestador abre a ficha num pedido seu, ou um co-tutor abre o perfil do pet (saúde, remédios, veterinário), fica registrado aqui. Uma vez por dia
        por pessoa.
      </Texto>

      {petId && nomePet && (
        <Pressable onPress={() => setSoEste((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="checkbox" accessibilityState={{ checked: soEste }}>
          <Ionicons name={soEste ? 'checkbox' : 'square-outline'} size={20} color={cores.primaria} />
          <Text style={{ color: cores.texto }}>Só {nomePet}</Text>
        </Pressable>
      )}

      {grupos.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 32 }}>
          <Ionicons name="eye-off-outline" size={40} color={cores.textoSuave} />
          <Texto suave centro>
            Ninguém abriu a ficha ainda.
          </Texto>
        </View>
      ) : (
        grupos.map((g) => (
          <View key={g.dia} style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase' }}>{diaTexto(g.dia)}</Text>
            <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda }}>
              {g.itens.map((a, i) => (
                <Pressable
                  key={a.id}
                  disabled={!a.pedidoId}
                  onPress={() => a.pedidoId && router.push(`/pedido/${a.pedidoId}`)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: cores.borda }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: a.papel === 'prestador' ? cores.primariaClara : cores.roxoClaro,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Ionicons name={a.papel === 'prestador' ? 'briefcase-outline' : 'people-outline'} size={17} color={a.papel === 'prestador' ? cores.primaria : cores.roxo} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: cores.texto }}>{a.quemNome}</Text>
                    <Text style={{ fontSize: 12, color: cores.textoSuave }}>
                      {a.papel === 'prestador' ? 'Prestador, no pedido' : 'Co-tutor'} · ficha de {a.petNome}
                      {a.em ? ` · ${a.em.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </Text>
                  </View>
                  {a.pedidoId && <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />}
                </Pressable>
              ))}
            </View>
          </View>
        ))
      )}

      <Texto suave centro tamanho={12}>
        O registro é feito pelo app de quem abre a ficha e mostra o uso normal do Petrilha.
      </Texto>
    </Tela>
  );
}
