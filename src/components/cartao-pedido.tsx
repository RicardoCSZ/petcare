import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import {
  ativo,
  brl,
  dataHora,
  dividirValor,
  fluxoDoPedido,
  nomesPets,
  prazoResposta,
  servicosDoPedido,
  statusLabel,
  textoServicosPetShop,
  textoDiarias,
  textoDuracao,
} from '@/lib/format';
import type { Pedido, StatusPedido } from '@/lib/types';

import { cores, raio } from './ui';
import { FotoPet, SeloStatus, visualServico } from './visual';

export function tituloPedido(p: Pedido) {
  const pets = nomesPets(p);
  if (p.tipo === 'transporte') {
    return p.servicoPetShop ? `${textoServicosPetShop(servicosDoPedido(p))} · ${p.pet.nome}` : `Transporte com ${p.pet.nome}`;
  }
  if (p.tipo === 'passeio') return `Passeio${p.duracaoMin ? ` de ${textoDuracao(p.duracaoMin)}` : ''} com ${pets}`;
  return `Hospedagem${p.diarias ? ` de ${textoDiarias(p.diarias)}` : ''} com ${pets}`;
}

/** Cartão de um pedido nas listas: pet com o ícone do serviço, quando, com quem, progresso e valor. */
export function CartaoPedido({ pedido, visao }: { pedido: Pedido; visao: 'tutor' | 'prestador' }) {
  const v = visualServico[pedido.tipo];
  const novoParaMim = pedido.status === 'aguardando' && visao === 'prestador';
  const emAndamento = ativo(pedido.status) && pedido.status !== 'aguardando';
  // Etapas depois do aceite (aguardando não conta como etapa).
  const etapas: StatusPedido[] = fluxoDoPedido(pedido).filter((s) => s !== 'aguardando');
  const etapa = etapas.indexOf(pedido.status);
  const prazo = pedido.status === 'aguardando' ? prazoResposta(pedido) : null;
  const avaliar = visao === 'tutor' && pedido.status === 'concluido' && !pedido.avaliado;

  return (
    <Pressable
      onPress={() => router.push(`/pedido/${pedido.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${tituloPedido(pedido)}, ${statusLabel(pedido.status, pedido.tipo)}`}
      style={({ pressed }) => ({
        backgroundColor: pressed ? cores.fundo : '#fff',
        borderRadius: raio.g,
        borderWidth: novoParaMim ? 2 : 1,
        borderColor: novoParaMim ? cores.primaria : cores.borda,
        overflow: 'hidden',
      })}>
      <View style={{ flexDirection: 'row', gap: 12, padding: 14 }}>
        {/* Pet com o ícone do serviço no canto */}
        <View style={{ alignSelf: 'flex-start' }}>
          <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={52} />
          <View
            style={{
              position: 'absolute',
              right: -4,
              bottom: -4,
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: v.cor,
              borderWidth: 2,
              borderColor: '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name={v.icone} size={12} color="#fff" />
          </View>
        </View>

        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Text style={{ flex: 1, fontWeight: '800', color: cores.texto, fontSize: 15 }} numberOfLines={2}>
              {pedido.serieId ? '🔁 ' : ''}
              {tituloPedido(pedido)}
            </Text>
            <SeloStatus status={pedido.status} />
          </View>
          <Linha icone="calendar-outline" texto={dataHora(pedido.agendadoPara)} />
          <Linha icone={visao === 'tutor' ? 'person-outline' : 'location-outline'} texto={visao === 'tutor' ? pedido.prestadorNome : pedido.bairro} />
        </View>
      </View>

      {/* Progresso das etapas, enquanto o serviço acontece */}
      {emAndamento && etapa >= 0 && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {etapas.map((s, i) => (
              <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= etapa ? v.cor : cores.borda }} />
            ))}
          </View>
          <Text style={{ fontSize: 12, color: cores.textoSuave }}>
            Etapa {etapa + 1} de {etapas.length} · {statusLabel(pedido.status, pedido.tipo)}
          </Text>
        </View>
      )}

      {/* Rodapé: valor e próxima ação */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: cores.borda,
          backgroundColor: '#FBFCFB',
        }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>
          {visao === 'tutor' ? brl(pedido.valor) : `Você recebe ${brl(dividirValor(pedido.valor).prestador)}`}
        </Text>
        {avaliar ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.avisoClaro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Ionicons name="star" size={13} color={cores.estrela} />
            <Text style={{ color: cores.aviso, fontWeight: '800', fontSize: 12 }}>Avaliar</Text>
          </View>
        ) : prazo ? (
          <Text style={{ fontSize: 12, color: novoParaMim ? cores.aviso : cores.textoSuave, fontWeight: novoParaMim ? '700' : '400' }}>
            {novoParaMim ? 'Responda até' : 'Resposta até'} {dataHora(new Date(prazo))}
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13 }}>Ver detalhes</Text>
            <Ionicons name="chevron-forward" size={14} color={cores.primaria} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

function Linha({ icone, texto }: { icone: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icone} size={14} color={cores.textoSuave} />
      <Text style={{ fontSize: 13, color: cores.textoSuave, flexShrink: 1 }} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}
