import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { fimDoServico, verificarDisponibilidade, watchOcupacoesFuturas } from '@/lib/agenda';
import { watchMeusPets, watchPedidosTutor, watchPrestadores } from '@/lib/api';
import { atendePet } from '@/lib/atendimento';
import { brl, statusDesfeitos } from '@/lib/format';
import { distanciaKm, formatarDistancia } from '@/lib/geo';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { definirRascunho, enviarRascunho, precoDo, type Rascunho } from '@/lib/rascunho';
import type { Pedido, Perfil } from '@/lib/types';

import { Avatar, Nota, cores, raio } from './ui';

/** Antecedência mínima para ainda valer a pena pedir a outro prestador. */
const MIN_ANTES = 30 * 60_000;

/**
 * Pedido recusado ou que expirou, com o horário ainda pela frente: até 3 prestadores livres que
 * atendem o mesmo serviço e o(s) pet(s), para pedir de novo com um toque (mesmos dados).
 */
export function CartaoSubstitutos({ pedido }: { pedido: Pedido }) {
  const { user, perfil, contato } = useAuth();
  const [agora] = useState(() => Date.now());
  const elegivel =
    !!user && user.uid === pedido.tutorId && ['recusado', 'expirado'].includes(pedido.status) && pedido.agendadoPara.toMillis() > agora + MIN_ANTES;
  const meus = useWatch(watchPedidosTutor, elegivel ? [user!.uid] : null);
  const prestadores = useWatch(watchPrestadores, elegivel ? [pedido.tipo] : null);
  const ocupacoes = useWatch(watchOcupacoesFuturas, elegivel ? [] : null);
  const pets = useWatch(watchMeusPets, elegivel ? [user!.uid] : null);
  const [enviando, setEnviando] = useState<string>();

  if (!elegivel || !meus || !prestadores || !ocupacoes || !pets || !perfil) return null;
  // Já pediu a outro (e esse não foi desfeito): não oferece de novo.
  if (meus.some((p) => p.substituiDe === pedido.id && !statusDesfeitos.includes(p.status))) return null;

  const quando = pedido.agendadoPara.toDate();
  const r: Rascunho = {
    tipo: pedido.tipo,
    petId: pedido.petId,
    outrosPetIds: pedido.outrosPetIds,
    quando,
    duracaoMin: pedido.duracaoMin,
    endereco: contato?.endereco ?? '',
    observacoes: pedido.observacoes ?? '',
    petShopId: pedido.petShopId ?? undefined,
    servicoPetShop: pedido.servicoPetShop ?? undefined,
    servicosExtras: pedido.servicosExtras,
    rotina: pedido.rotina,
    entrega: pedido.entrega,
    substituiDe: pedido.id,
  };
  const doPedido = pets.filter((p) => p.id === pedido.petId || pedido.outrosPetIds?.includes(p.id));
  const km = (p: Perfil) => (perfil.geo && p.geo ? distanciaKm(perfil.geo, p.geo) : null);
  const sugestoes = prestadores
    .filter((p) => p.id !== pedido.prestadorId && p.id !== user!.uid)
    .filter((p) => precoDo(p, r) != null && doPedido.every((x) => atendePet(p, x)))
    .filter(
      (p) =>
        !verificarDisponibilidade(
          p.agenda,
          ocupacoes.filter((o) => o.prestadorId === p.id),
          quando,
          fimDoServico(quando, pedido.duracaoMin),
          pedido.tipo === 'petsitter',
        ),
    )
    .sort(
      (a, b) =>
        Number(!!b.verificado) - Number(!!a.verificado) || (b.avaliacao ?? 0) - (a.avaliacao ?? 0) || (km(a) ?? Infinity) - (km(b) ?? Infinity),
    );

  async function pedir(p: Perfil) {
    if (!r.endereco && r.entrega !== 'tutor') {
      notify('Endereço', 'Cadastre seu endereço em Meus dados para pedir.');
      return router.push('/meus-dados');
    }
    setEnviando(p.id);
    try {
      definirRascunho(r);
      const id = await enviarRascunho(perfil!, contato, p);
      if (id) router.replace(`/pedido/${id}`);
    } catch {
      notify('Erro', 'Não foi possível enviar. O horário pode ter sido ocupado; veja os outros prestadores.');
    } finally {
      setEnviando(undefined);
    }
  }

  function verTodos() {
    definirRascunho(r);
    router.push('/solicitar/prestador');
  }

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 2, borderColor: cores.primaria, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="swap-horizontal" size={20} color={cores.primaria} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Peça a outro prestador</Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }}>
            {sugestoes.length ? 'Livres no mesmo horário, com os mesmos dados do pedido.' : 'Ninguém livre neste horário agora.'}
          </Text>
        </View>
      </View>

      {sugestoes.slice(0, 3).map((p) => {
        const d = km(p);
        return (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: cores.borda }}>
            <Pressable onPress={() => router.push(`/prestador-perfil/${p.id}`)} accessibilityLabel={`Perfil de ${p.nome}`}>
              <Avatar foto={p.foto} nome={p.nome} tamanho={44} />
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={{ fontWeight: '700', color: cores.texto, flexShrink: 1 }} numberOfLines={1}>
                  {p.nome}
                </Text>
                {p.verificado ? <Ionicons name="shield-checkmark" size={14} color={cores.primaria} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Nota nota={p.avaliacao} />
                {d != null ? <Text style={{ fontSize: 12, color: cores.textoSuave }}>· {formatarDistancia(d * 1000)}</Text> : null}
              </View>
            </View>
            <Pressable
              onPress={() => pedir(p)}
              disabled={!!enviando}
              accessibilityRole="button"
              style={{ alignItems: 'center', backgroundColor: cores.primaria, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, opacity: enviando && enviando !== p.id ? 0.5 : 1 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{enviando === p.id ? 'Enviando…' : 'Pedir'}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11 }}>{brl(precoDo(p, r)!)}</Text>
            </Pressable>
          </View>
        );
      })}

      <Pressable onPress={verTodos} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 4 }}>
        <Text style={{ color: cores.primaria, fontWeight: '700' }}>
          {sugestoes.length > 3 ? `Ver todos os ${sugestoes.length} livres` : 'Ver todos os prestadores'}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={cores.primaria} />
      </Pressable>
    </View>
  );
}
