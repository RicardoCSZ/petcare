import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { fimDoServico } from '@/lib/agenda';
import { watchPerfil } from '@/lib/api';
import { abrirConversa } from '@/lib/chat';
import { STATUS_DIARIO, diaDaHospedagem, rotinaPorDia, situacaoRotina, watchDiario } from '@/lib/diario';
import { brl, dataHora, fluxoDoPedido, hora, prazoResposta, statusLabel, textoDuracao } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { watchPresenca } from '@/lib/presenca';
import { kmPercorridos, rastreavel, watchRastro } from '@/lib/rastreio';
import type { Pedido, StatusPedido } from '@/lib/types';

import { tituloPedido } from './cartao-pedido';
import { Avatar, Botao, Nota, cores, raio, type NomeIcone } from './ui';
import { FotoPet, SeloStatus, visualServico } from './visual';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const textoKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`);

function diaRelativo(d: Date, agora: number) {
  const zero = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((zero(d) - zero(new Date(agora))) / 86_400_000);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias === -1) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase());
}

/** O que está acontecendo agora, em uma frase e um complemento. */
function situacao(p: Pedido, minutos: number | null, fim: Date) {
  const pet = p.pet.nome;
  const nome = p.prestadorNome.split(' ')[0];
  const hospedagem = p.tipo === 'petsitter';
  const hhmm = fim.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const prazo = prazoResposta(p);
  const m: Partial<Record<StatusPedido, [string, string]>> = {
    aguardando: [`Aguardando ${nome} responder`, prazo ? `Resposta até ${dataHora(new Date(prazo))}` : 'Você recebe um aviso quando responder'],
    aceito: [`${nome} confirmou o pedido`, hospedagem && p.entrega === 'tutor' ? `Leve ${pet} até a casa do cuidador no horário` : `Busca ${pet} no horário combinado`],
    a_caminho: [`${nome} está indo buscar ${pet}`, 'Avisamos quando chegar no endereço'],
    em_andamento: hospedagem
      ? [`${pet} está hospedado com ${nome}`, 'Acompanhe a rotina no diário']
      : [`${pet} está passeando com ${nome}`, `${minutos != null ? `Há ${textoDuracao(Math.max(1, minutos))} · ` : ''}termina por volta de ${hhmm}`],
  };
  return m[p.status] ?? [statusLabel(p.status, p.tipo), `Com ${nome}`];
}

/**
 * Cartão grande de "Acontecendo agora" no início do tutor (como o do CareLink): o que está
 * acontecendo, quando, com quem, números ao vivo e os atalhos. `somenteLeitura` é o co-tutor, que
 * não conversa com o prestador.
 */
export function CartaoAcontecendo({ pedido, somenteLeitura = false }: { pedido: Pedido; somenteLeitura?: boolean }) {
  const v = visualServico[pedido.tipo];
  const hospedagem = pedido.tipo === 'petsitter';
  const prestador = useWatch(watchPerfil, [pedido.prestadorId]);
  const presenca = useWatch(watchPresenca, [pedido.id]) ?? {};
  const rastro = useWatch(watchRastro, rastreavel(pedido) ? [pedido.id] : null);
  const diario = useWatch(watchDiario, hospedagem ? [pedido.id] : null);
  const [abrindo, setAbrindo] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(i);
  }, []);

  const inicio = pedido.agendadoPara.toDate();
  const fim = fimDoServico(inicio, pedido.duracaoMin);
  const comecou = pedido.tempos.em_andamento?.toMillis();
  const minutos = comecou ? Math.max(0, Math.round((agora - comecou) / 60_000)) : null;
  const [frase, complemento] = situacao(pedido, minutos, fim);

  const etapas: StatusPedido[] = fluxoDoPedido(pedido).filter((s) => s !== 'aguardando');
  const etapa = etapas.indexOf(pedido.status);

  const numeros: { icone: NomeIcone; valor: string; rotulo: string }[] = [];
  if (hospedagem && pedido.status === 'em_andamento' && rotinaPorDia(pedido) && diario) {
    const dia = diaDaHospedagem(pedido, agora);
    const { feitos, total } = situacaoRotina(pedido, diario, dia);
    numeros.push({ icone: 'calendar-outline', valor: `${dia + 1} de ${pedido.diarias}`, rotulo: 'diária' });
    if (total) numeros.push({ icone: 'checkbox-outline', valor: `${feitos}/${total}`, rotulo: 'rotina de hoje' });
    numeros.push({ icone: 'document-text-outline', valor: String(diario.filter((r) => r.tipo !== 'tarefa').length), rotulo: 'registros' });
  } else {
    if (presenca.checkin) numeros.push({ icone: 'location-outline', valor: hora(presenca.checkin.em), rotulo: 'check-in' });
    if (minutos != null) numeros.push({ icone: 'time-outline', valor: textoDuracao(Math.max(1, minutos)), rotulo: 'de serviço' });
    if (rastro?.pontos.length) numeros.push({ icone: 'navigate-outline', valor: textoKm(kmPercorridos(rastro.pontos)), rotulo: 'percorridos' });
  }

  const quando = hospedagem
    ? `Entrada ${dataHora(pedido.agendadoPara)} · saída ${dataHora(fim)}`
    : `${hora(pedido.agendadoPara)} às ${fim.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  async function conversar() {
    setAbrindo(true);
    try {
      router.push(`/chat/${await abrirConversa(pedido)}`);
    } catch {
      notify('Erro', 'Não foi possível abrir a conversa.');
    } finally {
      setAbrindo(false);
    }
  }

  const acompanhar = hospedagem && STATUS_DIARIO.includes(pedido.status) ? 'Ver diário' : rastreavel(pedido) ? 'Ver no mapa' : 'Ver detalhes';
  const abrir = () =>
    router.push(hospedagem && STATUS_DIARIO.includes(pedido.status) ? { pathname: '/diario/[id]', params: { id: pedido.id } } : `/pedido/${pedido.id}`);

  return (
    <Pressable
      onPress={() => router.push(`/pedido/${pedido.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${tituloPedido(pedido)}, ${statusLabel(pedido.status, pedido.tipo)}`}
      style={({ pressed }) => ({ backgroundColor: pressed ? cores.fundo : '#fff', borderRadius: raio.xg, borderWidth: 1, borderColor: cores.borda, padding: 16, gap: 14 })}>
      {/* Serviço e situação */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View>
          <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={60} />
          <View
            style={{
              position: 'absolute',
              right: -4,
              bottom: -4,
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: v.cor,
              borderWidth: 2,
              borderColor: '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name={v.icone} size={13} color="#fff" />
          </View>
        </View>
        <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }} numberOfLines={2}>
            {tituloPedido(pedido)}
          </Text>
          <SeloStatus status={pedido.status} />
        </View>
      </View>

      {/* O que está acontecendo */}
      <View style={{ backgroundColor: v.claro, borderRadius: raio.m, padding: 12, gap: 2 }}>
        <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{frase}</Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{complemento}</Text>
      </View>

      {/* Quando */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 50, borderRadius: raio.m, borderWidth: 1, borderColor: cores.borda, alignItems: 'center', paddingVertical: 5 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: v.cor, textTransform: 'uppercase' }}>{MESES_CURTOS[inicio.getMonth()]}</Text>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{inicio.getDate()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }}>{diaRelativo(inicio, agora)}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{quando}</Text>
        </View>
      </View>

      {/* Com quem */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar foto={prestador?.foto} nome={pedido.prestadorNome} tamanho={50} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }} numberOfLines={1}>
            {pedido.prestadorNome} {prestador?.verificado ? <Ionicons name="shield-checkmark" size={14} color={cores.primaria} /> : null}
          </Text>
          {prestador && <Nota nota={prestador.avaliacao} total={prestador.avaliacoes ?? 0} />}
        </View>
      </View>

      {numeros.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {numeros.map((n) => (
            <View key={n.rotulo} style={{ flex: 1, backgroundColor: cores.fundo, borderRadius: raio.m, padding: 10, alignItems: 'center', gap: 2 }}>
              <Ionicons name={n.icone} size={16} color={v.cor} />
              <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }} numberOfLines={1}>
                {n.valor}
              </Text>
              <Text style={{ fontSize: 11, color: cores.textoSuave }} numberOfLines={1}>
                {n.rotulo}
              </Text>
            </View>
          ))}
        </View>
      )}

      {etapa >= 0 && (
        <View style={{ gap: 6 }}>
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

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 12 }}>
        <Text style={{ color: cores.textoSuave, fontSize: 13 }}>Pago direto ao prestador</Text>
        <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 16 }}>{brl(pedido.valor)}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!somenteLeitura && (
          <View style={{ flex: 1 }}>
            <Botao
              titulo="Conversar"
              variante="secundario"
              carregando={abrindo}
              icone={<Ionicons name="chatbubbles-outline" size={18} color={cores.primaria} />}
              onPress={conversar}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Botao titulo={acompanhar} onPress={abrir} />
        </View>
      </View>
    </Pressable>
  );
}
