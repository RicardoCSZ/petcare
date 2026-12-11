import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { fimDoServico } from '@/lib/agenda';
import { getPedidoPrivado, watchPerfil } from '@/lib/api';
import { abrirConversa } from '@/lib/chat';
import { STATUS_DIARIO, diaDaHospedagem, rotinaPorDia, situacaoRotina, watchDiario } from '@/lib/diario';
import { calcularValores } from '@/lib/comissao';
import { brl, dataHora, fluxoDoPedido, hora, prazoResposta, statusLabel, textoDuracao } from '@/lib/format';
import { pagamentoExigido, watchConfigPagamentos } from '@/lib/pagamentos';
import { useWatch } from '@/lib/hooks';
import { abrirNoMapa } from '@/lib/mapas';
import { notify } from '@/lib/notify';
import { watchPresenca } from '@/lib/presenca';
import { kmPercorridos, rastreavel, watchRastro } from '@/lib/rastreio';
import type { Pedido, PedidoPrivado, StatusPedido } from '@/lib/types';

import { tituloPedido } from './cartao-pedido';
import { Botao, Nota, cores, raio, type NomeIcone } from './ui';
import { FotoPet, SeloStatus, visualServico } from './visual';
import { AvatarOnline } from './online';

const textoKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`);

function diaRelativo(d: Date, agora: number) {
  const zero = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((zero(d) - zero(new Date(agora))) / 86_400_000);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias === -1) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase());
}

/** O que está acontecendo agora, para o prestador: o que ele tem que fazer. */
function situacaoPrestador(p: Pedido, minutos: number | null, fim: Date, fezCheckin: boolean) {
  const pet = p.pet.nome;
  const hospedagem = p.tipo === 'petsitter';
  const tutorTraz = hospedagem && p.entrega === 'tutor';
  const hhmm = fim.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const m: Partial<Record<StatusPedido, [string, string]>> = {
    aceito: [tutorTraz ? `${p.tutorNome.split(' ')[0]} traz ${pet} até você` : `Buscar ${pet} no horário combinado`, tutorTraz ? 'Confirme quando receber o pet' : 'Toque em "Estou a caminho" quando sair'],
    a_caminho: fezCheckin ? [`Você chegou para buscar ${pet}`, 'Comece o serviço quando estiver com o pet'] : [`Indo buscar ${pet}`, 'Faça o check-in ao chegar no endereço'],
    em_andamento: hospedagem
      ? [`${pet} está hospedado com você`, 'Marque a rotina no diário']
      : p.tipo === 'transporte'
        ? [`Levando ${pet} ao pet shop`, 'Toque em "Cheguei ao Pet Shop" ao chegar']
        : [`Em serviço com ${pet}`, `${minutos != null ? `Há ${textoDuracao(Math.max(1, minutos))} · ` : ''}termina por volta de ${hhmm}`],
  };
  return m[p.status] ?? [statusLabel(p.status, p.tipo), `Com ${pet}`];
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
      : p.tipo === 'transporte'
        ? [`${nome} está levando ${pet} ao pet shop`, 'Acompanhe pelo mapa']
        : [`${pet} está passeando com ${nome}`, `${minutos != null ? `Há ${textoDuracao(Math.max(1, minutos))} · ` : ''}termina por volta de ${hhmm}`],
  };
  return m[p.status] ?? [statusLabel(p.status, p.tipo), `Com ${nome}`];
}

/**
 * Cartão grande do serviço em andamento ou do próximo, no início (como o do CareLink): o que está
 * acontecendo, quando, com quem, números ao vivo e os atalhos. `somenteLeitura` é o co-tutor, que
 * não conversa com o prestador. Na visão do prestador, a outra pessoa é o tutor e entram o
 * endereço e o telefone, liberados depois do aceite.
 */
export function CartaoAcontecendo({ pedido, visao = 'tutor', somenteLeitura = false }: { pedido: Pedido; visao?: 'tutor' | 'prestador'; somenteLeitura?: boolean }) {
  const v = visualServico[pedido.tipo];
  const hospedagem = pedido.tipo === 'petsitter';
  const souPrestador = visao === 'prestador';
  const outro = useWatch(watchPerfil, [souPrestador ? pedido.tutorId : pedido.prestadorId]);
  const [privado, setPrivado] = useState<PedidoPrivado | null>(null);
  const presenca = useWatch(watchPresenca, [pedido.id]) ?? {};
  const rastro = useWatch(watchRastro, rastreavel(pedido) ? [pedido.id] : null);
  const diario = useWatch(watchDiario, hospedagem ? [pedido.id] : null);
  const [abrindo, setAbrindo] = useState(false);
  const pagamentosAtivos = pagamentoExigido(useWatch(watchConfigPagamentos, []), pedido);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    if (!souPrestador) return;
    let cancelado = false;
    getPedidoPrivado(pedido.id).then((p) => !cancelado && setPrivado(p));
    return () => {
      cancelado = true;
    };
  }, [souPrestador, pedido.id, pedido.status]);

  const inicio = pedido.agendadoPara.toDate();
  const fimAgendado = fimDoServico(inicio, pedido.duracaoMin);
  const comecou = pedido.tempos.em_andamento?.toMillis();
  // Começou atrasado/adiantado: o fim previsto conta a partir do início real (hospedagem segue a saída marcada).
  const fim = comecou && !hospedagem ? fimDoServico(new Date(comecou), pedido.duracaoMin) : fimAgendado;
  const minutos = comecou ? Math.max(0, Math.round((agora - comecou) / 60_000)) : null;
  const [frase, complemento] = souPrestador ? situacaoPrestador(pedido, minutos, fim, !!presenca.checkin) : situacao(pedido, minutos, fim);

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
    ? `Entrada ${dataHora(pedido.agendadoPara)} · saída ${dataHora(fimAgendado)}`
    : `${diaRelativo(inicio, agora)}, ${hora(pedido.agendadoPara)} às ${fimAgendado.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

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

  const noDiario = hospedagem && STATUS_DIARIO.includes(pedido.status);
  const acompanhar = souPrestador
    ? noDiario
      ? 'Marcar rotina'
      : pedido.status === 'a_caminho' && !presenca.checkin
        ? 'Fazer check-in'
        : 'Abrir pedido'
    : noDiario
      ? 'Ver diário'
      : rastreavel(pedido)
        ? 'Ver no mapa'
        : 'Ver detalhes';
  const nomeOutro = souPrestador ? pedido.tutorNome : pedido.prestadorNome;
  // Hospedagem em que o tutor leva: o endereço do pedido não é para onde o prestador vai.
  const mostraEndereco = souPrestador && !!privado?.endereco && !(hospedagem && pedido.entrega === 'tutor');
  const dadosPet = [pedido.pet.raca, pedido.pet.pesoKg ? `${pedido.pet.pesoKg} kg` : '', pedido.pet.temperamento].filter(Boolean).join(' · ');
  const abrir = () =>
    router.push(noDiario ? { pathname: '/diario/[id]', params: { id: pedido.id } } : `/pedido/${pedido.id}`);

  const valorTexto = brl(!pagamentosAtivos ? pedido.valor : souPrestador ? calcularValores(pedido.valor).repasse : calcularValores(pedido.valor).totalTutor);
  const pagamentoTexto = !pagamentosAtivos
    ? souPrestador
      ? 'Você recebe direto do tutor'
      : 'Pago direto ao prestador'
    : pedido.pagamento === 'pago'
      ? souPrestador
        ? 'Pago pelo app · você recebe'
        : 'Pago pelo app'
      : souPrestador
        ? 'Aguardando Pix · você recebe'
        : 'Pagamento por Pix no app';

  return (
    // Borda e botões na cor do serviço: roxo na hospedagem, marrom no passeio, azul no transporte.
    <View style={{ backgroundColor: '#fff', borderRadius: raio.xg, borderWidth: 2, borderColor: v.cor, overflow: 'hidden' }}>
      {/* Só o topo abre o pedido: botão dentro de botão não é válido (e o leitor de tela não alcança os de dentro). */}
      <Pressable
        onPress={() => router.push(`/pedido/${pedido.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${tituloPedido(pedido)}, ${statusLabel(pedido.status, pedido.tipo)}. ${frase}`}
        style={({ pressed }) => ({ padding: 16, paddingBottom: 12, gap: 12, opacity: pressed ? 0.7 : 1 })}>
        {/* Serviço, quando e situação */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View>
            <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={56} />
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
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }} numberOfLines={2}>
              {tituloPedido(pedido)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="calendar-outline" size={13} color={cores.textoSuave} />
              <Text style={{ color: cores.textoSuave, fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
                {quando}
              </Text>
            </View>
          </View>
          <SeloStatus status={pedido.status} />
        </View>

        {/* O que está acontecendo agora */}
        <View style={{ backgroundColor: v.claro, borderRadius: raio.m, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: v.cor, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={v.icone} size={19} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{frase}</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{complemento}</Text>
          </View>
        </View>

        {/* Etapas */}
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

        {/* Números ao vivo numa faixa só */}
        {numeros.length > 0 && (
          <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: cores.borda, borderRadius: raio.m, paddingVertical: 10 }}>
            {numeros.map((n, i) => (
              <View key={n.rotulo} style={{ flex: 1, alignItems: 'center', gap: 1, borderLeftWidth: i ? 1 : 0, borderLeftColor: cores.borda }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name={n.icone} size={14} color={v.cor} />
                  <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }} numberOfLines={1}>
                    {n.valor}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: cores.textoSuave }} numberOfLines={1}>
                  {n.rotulo}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Pressable>

      <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 12 }}>
        {/* Com quem, com o chat ao lado */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <AvatarOnline uid={souPrestador ? pedido.tutorId : pedido.prestadorId} foto={outro?.foto} nome={nomeOutro} tamanho={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }} numberOfLines={1}>
              {nomeOutro} {!souPrestador && outro?.verificado ? <Ionicons name="shield-checkmark" size={14} color={v.cor} /> : null}
            </Text>
            {souPrestador ? (
              <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
                Tutor de {pedido.pet.nome} · {pedido.bairro}
              </Text>
            ) : (
              outro && <Nota nota={outro.avaliacao} total={outro.avaliacoes ?? 0} />
            )}
          </View>
          {!somenteLeitura && (
            <Pressable
              onPress={conversar}
              disabled={abrindo}
              accessibilityRole="button"
              accessibilityLabel={`Conversar com ${nomeOutro.split(' ')[0]}`}
              hitSlop={6}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 40,
                paddingHorizontal: 14,
                borderRadius: 20,
                borderWidth: 1.5,
                borderColor: v.cor,
                opacity: pressed || abrindo ? 0.6 : 1,
              })}>
              <Ionicons name="chatbubbles-outline" size={17} color={v.cor} />
              <Text style={{ color: v.cor, fontWeight: '800', fontSize: 14 }}>Conversar</Text>
            </Pressable>
          )}
        </View>

        {souPrestador && dadosPet ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="paw-outline" size={18} color={v.cor} />
            <Text style={{ flex: 1, color: cores.texto, fontSize: 14 }} numberOfLines={2}>
              {dadosPet}
            </Text>
          </View>
        ) : null}

        {mostraEndereco && (
          <Pressable onPress={() => abrirNoMapa(privado!.endereco)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="location-outline" size={18} color={v.cor} />
            <Text style={{ flex: 1, color: cores.texto, fontSize: 14 }} numberOfLines={2}>
              {privado!.endereco}
            </Text>
            <Text style={{ color: v.cor, fontWeight: '700', fontSize: 13 }}>Abrir mapa</Text>
          </Pressable>
        )}
      </View>

      {/* Rodapé: valor e a ação principal */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: v.claro, paddingHorizontal: 16, paddingVertical: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 17 }}>{valorTexto}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 12 }} numberOfLines={1}>
            {pagamentoTexto}
          </Text>
        </View>
        <View style={{ minWidth: 150 }}>
          <Botao titulo={acompanhar} cor={v.cor} onPress={abrir} />
        </View>
      </View>
    </View>
  );
}
