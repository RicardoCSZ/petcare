import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { tituloPedido } from '@/components/cartao-pedido';
import { CartaoPetPedido } from '@/components/cartao-pet-pedido';
import { CartaoAvaliarLoja } from '@/components/cartao-avaliar-loja';
import { CartaoDiario } from '@/components/cartao-diario';
import { CartaoSubstitutos } from '@/components/cartao-substitutos';
import { FotosServico } from '@/components/fotos-servico';
import { MapaAoVivo } from '@/components/mapa-ao-vivo';
import { Emergencia } from '@/components/emergencia';
import { PagamentoPedido } from '@/components/pagamento-pedido';
import { Botao, Campo, Carregando, Cartao, Chips, Link, Nota, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { FotoPet, SeloStatus } from '@/components/visual';
import { AvatarOnline } from '@/components/online';
import { useAuth } from '@/context/AuthContext';
import { fimDoServico } from '@/lib/agenda';
import { registrarAcesso } from '@/lib/acessos';
import { abrirConversa } from '@/lib/chat';
import { repetirPedido } from '@/lib/repetir';
import { avaliarPedido, getPedidoPrivado, mudarStatus, watchPedido, watchPedidosPrestador, watchPedidosTutor, watchPerfil, watchPetShops } from '@/lib/api';
import { aceitarSerie, cancelarSerie, daSerie, recusarSerie } from '@/lib/serie';
import {
  MIN_ANTES_CANCELAR,
  MIN_NAO_COMPARECEU,
  acaoPrestador,
  ativo,
  brl,
  dataHora,
  fluxoDoPedido,
  hora,
  podeCancelar,
  prazoResposta,
  proximoStatus,
  servicosDoPedido,
  statusDesfeitos,
  statusLabel,
  textoDiarias,
  textoServicosPetShop,
} from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { categoriaLabel, statusProblemaLabel, watchMeuProblema } from '@/lib/problemas';
import { calcularValores } from '@/lib/comissao';
import { podeReceber, watchConfigPagamentos } from '@/lib/pagamentos';
import { abrirNoMapa } from '@/lib/mapas';
import { formatarPlaca, textoVeiculo } from '@/lib/verificacao';
import { DISTANCIA_MAX_M, checkOutNoBatch, fazerCheckIn, textoDistancia, verificarPresenca, watchPresenca, type Presenca, type Verificacao } from '@/lib/presenca';
import type { Pedido, PedidoPrivado, StatusPedido } from '@/lib/types';

/** Minutos desde um status, atualizando a cada 30 s. */
function useMinutosDesde(t?: { toMillis: () => number }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!t) return;
    const i = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(i);
  }, [t]);
  return t ? Math.max(0, Math.round((agora - t.toMillis()) / 60_000)) : null;
}

function mensagem(p: Pedido) {
  const pet = p.pet.nome;
  const m: Partial<Record<StatusPedido, string>> = {
    aguardando: 'Aguardando o prestador aceitar',
    aceito: 'Pedido aceito!',
    a_caminho: `Indo buscar ${pet}`,
    em_andamento: p.tipo === 'petsitter' ? `${pet} está hospedado` : p.tipo === 'transporte' ? `${pet} está indo para o pet shop` : `${pet} está passeando!`,
    no_petshop: `${pet} chegou ao Pet Shop`,
    servico_iniciado: 'Serviço em andamento',
    pronto_retorno: `${pet} está pronto para voltar`,
    retornando: `${pet} está voltando para casa`,
    concluido: 'Serviço concluído',
    cancelado: 'Pedido cancelado',
    recusado: 'O prestador recusou este pedido',
    expirado: 'O prestador não respondeu a tempo',
  };
  return m[p.status] ?? '';
}

/** Linha do tempo numerada (tela 9). */
function LinhaDoTempo({ p }: { p: Pedido }) {
  const fluxo: StatusPedido[] = fluxoDoPedido(p).filter((s) => s !== 'aguardando');
  const atual = fluxo.indexOf(p.status);
  return (
    <View>
      {fluxo.map((st, i) => {
        const feito = i <= atual;
        const corrente = i === atual;
        const t = p.tempos[st];
        return (
          <View key={st} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center' }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: feito ? cores.primaria : '#fff',
                  borderWidth: 2,
                  borderColor: feito ? cores.primaria : cores.borda,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {feito && !corrente ? (
                  <Ionicons name="checkmark" size={16} color="#fff" />
                ) : (
                  <Text style={{ color: feito ? '#fff' : cores.textoSuave, fontWeight: '700', fontSize: 12 }}>{i + 1}</Text>
                )}
              </View>
              {i < fluxo.length - 1 && <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: i < atual ? cores.primaria : cores.borda }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: 14 }}>
              <Text style={{ fontWeight: corrente ? '800' : '600', color: feito ? cores.texto : cores.textoSuave }}>{statusLabel(st, p.tipo)}</Text>
              <Text style={{ fontSize: 12, color: cores.textoSuave }}>{t ? `${hora(t)}${corrente ? ' · Em andamento' : ''}` : 'Aguardando'}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "Check-in às 14:02 · a 40 m do endereço" (a distância é o único dado de localização guardado). */
function RegistroPresenca({ rotulo, p }: { rotulo: string; p?: Presenca }) {
  if (!p) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
      <Ionicons name="location" size={16} color={p.distanciaM == null ? cores.textoSuave : cores.primaria} />
      <Texto suave tamanho={13}>
        {rotulo} às {hora(p.em)} · {textoDistancia(p.distanciaM)}
      </Texto>
    </View>
  );
}

/** Telas 8 e 9 — Acompanhamento do pedido (tutor e prestador). */
export default function DetalhePedido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, perfil, loading } = useAuth();
  const pedido = useWatch(watchPedido, [id]);
  const prestador = useWatch(watchPerfil, pedido ? [pedido.prestadorId] : null);
  // Prestador vê a foto de quem pediu (perfis são públicos para quem está logado).
  const tutorPerfil = useWatch(watchPerfil, pedido && user?.uid === pedido.prestadorId ? [pedido.tutorId] : null);
  const petShops = useWatch(watchPetShops, pedido?.petShopId ? [] : null);
  // Prestador: outros serviços dele, para avisar de conflito de horário ao aceitar.
  const meusPedidos = useWatch(watchPedidosPrestador, pedido && user?.uid === pedido.prestadorId ? [user.uid] : null);
  // Passeio recorrente (tutor ou co-tutor): os outros pedidos da série.
  const pedidosTutor = useWatch(watchPedidosTutor, pedido?.serieId && user?.uid !== pedido.prestadorId ? [pedido.tutorId] : null);
  const [privado, setPrivado] = useState<PedidoPrivado | null>(null);
  const presenca = useWatch(watchPresenca, [id]) ?? {};
  const meuProblema = useWatch(watchMeuProblema, user ? [id, user.uid] : null);
  // Pagamento pelo app (Pix com comissão) ligado em config/pagamentos.
  const cfgPagamentos = useWatch(watchConfigPagamentos, []);
  const pagamentosAtivos = cfgPagamentos?.ativo === true;
  const [nota, setNota] = useState('5');
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [agora] = useState(() => Date.now());
  const minutos = useMinutosDesde(pedido?.status === 'em_andamento' ? pedido.tempos.em_andamento : undefined);

  // Dados privados: o prestador só lê depois de aceitar; relê a cada mudança de status
  // (logo após aceitar a regra pode levar um instante para enxergar o novo status).
  const status = pedido?.status;
  useEffect(() => {
    if (!status || !ativo(status) || status === 'aguardando') return setPrivado(null);
    let cancelado = false;
    (async () => {
      for (let i = 0; i < 3 && !cancelado; i++) {
        const p = await getPedidoPrivado(id);
        if (p) return !cancelado && setPrivado(p);
        await new Promise((r) => setTimeout(r, 1000));
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [id, status]);

  // Prestador vê a ficha do pet (saúde, remédios): fica no registro "quem viu a ficha" do tutor.
  const fichaDoPrestador = pedido && user?.uid === pedido.prestadorId ? pedido : null;
  const fichaId = fichaDoPrestador?.id;
  useEffect(() => {
    if (fichaDoPrestador && perfil) registrarAcesso(fichaDoPrestador.tutorId, perfil.nome, { id: fichaDoPrestador.petId, nome: fichaDoPrestador.pet.nome }, fichaDoPrestador.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichaId, perfil?.nome]);

  // Sem conta (saiu com esta tela na pilha, ou abriu o link sem login): o pedido pode vir do cache.
  if (!loading && !user) return <Redirect href="/" />;
  if (pedido === undefined || !user) return <Carregando />;
  if (!pedido) return <Tela><Texto>Pedido não encontrado.</Texto></Tela>;

  const souPrestador = user?.uid === pedido.prestadorId;
  const souTutor = user?.uid === pedido.tutorId;
  // Co-tutor (src/lib/familia.ts): acompanha, mas não age no pedido nem conversa com o prestador.
  const souFamilia = !souPrestador && !souTutor;
  const prox = proximoStatus(pedido, pedido.status);
  const shop = petShops?.find((s) => s.id === pedido.petShopId);

  async function ir(para: StatusPedido, pergunta?: string) {
    if (pergunta && !(await confirm('Confirmar', pergunta))) return;
    // Com pagamento pelo app: aceitar exige conta para receber; sair para o serviço exige o Pix pago
    // (as regras também conferem o pagamento).
    if (pagamentosAtivos && para === 'aceito' && cfgPagamentos && !(await podeReceber(user!.uid, cfgPagamentos, perfil?.recebimentoOk))) {
      notify('Conta para receber', cfgPagamentos.modo === 'manual' ? 'Cadastre sua chave Pix em Recebimentos para aceitar pedidos.' : 'Cadastre sua conta bancária em Recebimentos para aceitar pedidos.');
      router.push('/recebimento');
      return;
    }
    if (pagamentosAtivos && pedido!.status === 'aceito' && (para === 'a_caminho' || para === 'em_andamento') && pedido!.pagamento !== 'pago') {
      notify('Aguardando pagamento', 'O tutor ainda não pagou o Pix. Você recebe um aviso quando o pagamento for confirmado.');
      return;
    }
    if (para === 'aceito') {
      const ini = pedido!.agendadoPara.toMillis();
      const fim = fimDoServico(pedido!.agendadoPara.toDate(), pedido!.duracaoMin).getTime();
      const choque = (meusPedidos ?? []).find(
        (p) =>
          p.id !== pedido!.id &&
          ativo(p.status) &&
          p.status !== 'aguardando' &&
          p.agendadoPara.toMillis() < fim &&
          fimDoServico(p.agendadoPara.toDate(), p.duracaoMin).getTime() > ini,
      );
      if (choque && !(await confirm('Conflito de horário', `Você já tem "${tituloPedido(choque)}" às ${hora(choque.agendadoPara)}. Aceitar mesmo assim?`, 'Aceitar'))) {
        return;
      }
    }
    setOcupado(true);
    try {
      await mudarStatus(pedido!, para);
    } catch (e) {
      if (e instanceof Error && e.message === 'sem-endereco') {
        notify('Seu endereço', 'Nesta hospedagem o tutor leva o pet até você. Cadastre seu endereço em Meus dados para aceitar.');
        router.push('/meus-dados');
      } else if (e instanceof Error && e.message === 'sem-crlv') {
        notify('CNH e CRLV', 'Para aceitar transportes, envie a CNH e o documento do carro (CRLV) e aguarde a aprovação.');
        router.push('/documentos');
      } else notify('Erro', 'Não foi possível atualizar o pedido.');
    } finally {
      setOcupado(false);
    }
  }

  /**
   * Lê a localização; devolve null se negada ou muito longe. Um pouco longe (o mapa pode errar
   * o número da casa) pede confirmação e registra a distância real, que o tutor vê.
   */
  async function conferirLocal(acao: string) {
    const v: Verificacao = await verificarPresenca(privado, pedido!.bairro);
    if (v.ok) return v;
    if (v.motivo === 'permissao') {
      notify(acao, 'Permita o acesso à localização para registrar sua presença no endereço do tutor.');
      return null;
    }
    if (v.distanciaM > DISTANCIA_MAX_M.aproximada) {
      notify(acao, `Você está ${textoDistancia(v.distanciaM)}. Vá até o endereço do tutor e tente de novo.`);
      return null;
    }
    const seguir = await confirm(
      acao,
      `O GPS indica que você está ${textoDistancia(v.distanciaM)}. O mapa às vezes erra a posição da casa.

Se você já está no endereço, continue. O tutor verá essa distância.`,
      'Estou no endereço',
    );
    return seguir ? { ok: true as const, distanciaM: v.distanciaM, precisaoM: v.precisaoM } : null;
  }

  async function checkIn() {
    setOcupado(true);
    try {
      const v = await conferirLocal('Check-in');
      if (v) await fazerCheckIn(pedido!, v);
    } catch {
      notify('Erro', 'Não foi possível fazer o check-in.');
    } finally {
      setOcupado(false);
    }
  }

  async function concluirComCheckOut() {
    // Hospedagem em que o tutor busca: a entrega é na casa do cuidador, sem conferir o GPS com o endereço do tutor.
    const tutorBusca = pedido!.tipo === 'petsitter' && pedido!.entrega === 'tutor';
    const tutor = pedido!.tutorNome.split(' ')[0];
    const pet = pedido!.pet.nome;
    const titulo = { passeio: 'Concluir o passeio?', transporte: 'Concluir o transporte?', petsitter: 'Concluir a hospedagem?' }[pedido!.tipo];
    const texto = tutorBusca
      ? `Confirme que ${tutor} já buscou ${pet}.`
      : `Confirme que ${pet} foi entregue em casa. Sua localização será registrada como check-out e o serviço será encerrado.`;
    // Concluir bem antes do combinado (ex.: hospedagem de 2 dias encerrada em 2 horas): avisa antes.
    const previsto = fimDoServico(pedido!.agendadoPara.toDate(), pedido!.duracaoMin);
    const antes = Date.now() < previsto.getTime() - 15 * 60_000;
    const combinado = { passeio: 'O passeio estava combinado', transporte: 'O transporte estava previsto', petsitter: 'A hospedagem estava combinada' }[pedido!.tipo];
    const aviso = antes
      ? `\n\n⚠️ Antes do horário: ${combinado.toLowerCase()} até ${dataHora(previsto)}. Só conclua se ${pet} já voltou para ${tutor} de verdade. Depois de concluído, o serviço não pode ser retomado.`
      : '';
    if (!(await confirm(titulo, texto + aviso, antes ? 'Concluir mesmo assim' : 'Concluir'))) return;
    setOcupado(true);
    try {
      const v = tutorBusca ? { distanciaM: null, precisaoM: null } : await conferirLocal('Check-out');
      if (v) await mudarStatus(pedido!, 'concluido', (b) => checkOutNoBatch(b, pedido!, v));
    } catch {
      notify('Erro', 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  }

  const serie = pedido.serieId ? daSerie((souPrestador ? meusPedidos : pedidosTutor) ?? [], pedido.serieId) : [];
  const pendentesSerie = serie.filter((p) => p.status === 'aguardando');
  const futurosSerie = serie.filter((p) => podeCancelar(p, agora));

  async function emLote(acao: (l: Pedido[]) => Promise<number>, lista: Pedido[], pergunta: string) {
    if (!(await confirm('Passeios recorrentes', pergunta))) return;
    setOcupado(true);
    try {
      const ok = await acao(lista);
      if (ok < lista.length) notify('Atenção', `${ok} de ${lista.length} atualizados. Confira os outros na lista.`);
    } finally {
      setOcupado(false);
    }
  }

  async function avaliar() {
    setOcupado(true);
    try {
      await avaliarPedido(pedido!, Number(nota), comentario.trim());
    } catch {
      notify('Erro', 'Não foi possível enviar a avaliação.');
    } finally {
      setOcupado(false);
    }
  }

  const tutorPodeCancelar = souTutor && podeCancelar(pedido, agora);
  // Aceito, mas já dentro dos 30 min antes do horário: explica por que não dá mais para cancelar.
  const cancelamentoEncerrado = souTutor && pedido.status === 'aceito' && !tutorPodeCancelar;
  const prestadorAge = souPrestador && (pedido.status === 'aguardando' || !!prox);
  const rodape =
    tutorPodeCancelar || prestadorAge || cancelamentoEncerrado ? (
      <>
        {souPrestador && pedido.status === 'aguardando' && (
          <>
            <Botao titulo="Aceitar pedido" carregando={ocupado} onPress={() => ir('aceito')} />
            <Botao titulo="Recusar" variante="perigoContorno" onPress={() => ir('recusado', 'Recusar este pedido?')} />
          </>
        )}
        {souPrestador && prox && (pedido.status === 'a_caminho' && !presenca.checkin ? (
          <Botao
            titulo={`Cheguei: check-in para buscar ${pedido.pet.nome}`}
            icone={<Ionicons name="location" size={18} color="#fff" />}
            carregando={ocupado}
            onPress={checkIn}
          />
        ) : prox === 'concluido' ? (
          <Botao
            titulo={pedido.tipo === 'petsitter' && pedido.entrega === 'tutor' ? `${pedido.pet.nome} foi buscado: concluir` : `Devolvi ${pedido.pet.nome}: check-out e concluir`}
            icone={<Ionicons name="location" size={18} color="#fff" />}
            carregando={ocupado}
            onPress={concluirComCheckOut}
          />
        ) : (
          <Botao
            titulo={
              pedido.tipo === 'petsitter' && prox === 'em_andamento'
                ? pedido.entrega === 'tutor'
                  ? `Recebi ${pedido.pet.nome}: começar hospedagem`
                  : `Peguei ${pedido.pet.nome}: começar hospedagem`
                : pedido.tipo === 'transporte' && prox === 'em_andamento'
                  ? `Peguei ${pedido.pet.nome}: levar ao pet shop`
                  : (acaoPrestador[prox] ?? statusLabel(prox, pedido.tipo))
            }
            carregando={ocupado}
            onPress={() => ir(prox)}
          />
        ))}
        {tutorPodeCancelar && (
          <Botao
            titulo="Cancelar pedido"
            variante="perigoContorno"
            onPress={() =>
              ir(
                'cancelado',
                pedido.status === 'aceito'
                  ? `Cancelar este pedido? Faltando menos de ${MIN_ANTES_CANCELAR} min para o horário não dá mais para cancelar.`
                  : 'Cancelar este pedido?',
              )
            }
          />
        )}
        {cancelamentoEncerrado && (
          <Texto suave centro tamanho={13}>
            Não é mais possível cancelar: faltam menos de {MIN_ANTES_CANCELAR} min para o horário. Se o prestador não aparecer, use “Relatar um problema” ou
            cancele {MIN_NAO_COMPARECEU / 60} h depois do horário.
          </Texto>
        )}
      </>
    ) : undefined;

  return (
    <Tela rodape={rodape}>
      {souFamilia && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: cores.roxoClaro, borderRadius: 12, padding: 10 }}>
          <Ionicons name="people" size={18} color={cores.roxo} />
          <Texto tamanho={13}>Você acompanha como co-tutor de {pedido.tutorNome.split(' ')[0]}.</Texto>
        </View>
      )}
      {/* Cabeçalho: quem está com o pet */}
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {souPrestador ? (
            <AvatarOnline uid={pedido.tutorId} foto={tutorPerfil?.foto} nome={pedido.tutorNome} tamanho={56} />
          ) : (
            <AvatarOnline uid={pedido.prestadorId} foto={prestador?.foto} nome={pedido.prestadorNome} tamanho={56} />
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto, flexShrink: 1 }} numberOfLines={1}>
                {souPrestador ? pedido.tutorNome : pedido.prestadorNome}
              </Text>
              <SeloStatus status={pedido.status} />
            </View>
            {!souPrestador && prestador ? (
              (prestador.avaliacoes ?? 0) > 0 ? (
                <Nota nota={prestador.avaliacao} total={prestador.avaliacoes} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="sparkles-outline" size={14} color={cores.primaria} />
                  <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13 }}>Novo no PetCare</Text>
                </View>
              )
            ) : null}
            {/* O que está acontecendo agora, com um ponto verde quando o serviço já começou. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {ativo(pedido.status) && pedido.status !== 'aguardando' ? (
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: pedido.status === 'aceito' ? cores.aviso : cores.sucesso }} />
              ) : null}
              <Text style={{ color: cores.texto, fontWeight: '700', fontSize: 14, flexShrink: 1 }}>{mensagem(pedido)}</Text>
            </View>
            {minutos != null && (
              <Texto suave tamanho={13}>
                {minutos} min em andamento
              </Texto>
            )}
          </View>
        </View>
        {/* Transporte aceito: carro do motorista, para conferir na hora da busca. */}
        {pedido.veiculo && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.azulClaro, borderRadius: 12, padding: 10, marginTop: 6 }}>
            {prestador?.fotoVeiculo ? (
              <Image source={{ uri: prestador.fotoVeiculo }} style={{ width: 64, height: 44, borderRadius: 8 }} accessibilityLabel="Foto do carro" />
            ) : (
              <Ionicons name="car-sport" size={22} color={cores.azul} />
            )}
            <View style={{ flex: 1 }}>
              <Texto negrito tamanho={14}>
                {textoVeiculo(pedido.veiculo)}
              </Texto>
              <Texto suave tamanho={12}>
                {souPrestador ? 'Carro informado ao tutor' : 'Confira o carro e a placa antes de entregar o pet'}
              </Texto>
            </View>
            <View style={{ backgroundColor: '#fff', borderRadius: 6, borderWidth: 1.5, borderColor: cores.texto, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Text style={{ fontWeight: '800', letterSpacing: 1, color: cores.texto }}>{formatarPlaca(pedido.veiculo.placa)}</Text>
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          {!souFamilia && (
            <View style={{ flex: 1 }}>
              <Botao
                titulo="Conversar"
                variante="secundario"
                icone={<Ionicons name="chatbubbles-outline" size={18} color={cores.primaria} />}
                onPress={async () => {
                  try {
                    router.push(`/chat/${await abrirConversa(pedido)}`);
                  } catch {
                    notify('Erro', 'Não foi possível abrir a conversa.');
                  }
                }}
              />
            </View>
          )}
          {!souPrestador && (
            <View style={{ flex: 1 }}>
              <Botao
                titulo="Ver perfil"
                variante="claro"
                icone={<Ionicons name="person-circle-outline" size={18} color={cores.texto} />}
                onPress={() => router.push(`/prestador-perfil/${pedido.prestadorId}`)}
              />
            </View>
          )}
        </View>
      </Cartao>

      {/* Emergência: só para quem está com o pet. */}
      <Emergencia pedido={pedido} souPrestador={souPrestador} />

      <PagamentoPedido pedido={pedido} souPrestador={souPrestador} souTutor={souTutor} />

      <CartaoSubstitutos pedido={pedido} />

      <MapaAoVivo pedido={pedido} souPrestador={souPrestador} />

      <CartaoDiario pedido={pedido} souPrestador={souPrestador} />

      <FotosServico pedido={pedido} uid={user.uid} />

      <Cartao>
        <Subtitulo>{tituloPedido(pedido)}</Subtitulo>
        <Texto suave tamanho={13}>
          {pedido.tipo === 'petsitter' && pedido.diarias
            ? `Entrada ${dataHora(pedido.agendadoPara)} · saída ${dataHora(fimDoServico(pedido.agendadoPara.toDate(), pedido.duracaoMin))} (${textoDiarias(pedido.diarias)})`
            : dataHora(pedido.agendadoPara)}{' '}
          ·{' '}
          {souPrestador
            ? `você recebe ${brl(pagamentosAtivos ? calcularValores(pedido.valor).repasse : pedido.valor)}`
            : `total ${brl(pagamentosAtivos ? calcularValores(pedido.valor).totalTutor : pedido.valor)}`}
        </Texto>
        <View style={{ height: 8 }} />
        {pedido.status === 'aguardando' && prazoResposta(pedido) !== null && (
          <Texto suave tamanho={13}>
            {souPrestador ? 'Responda' : 'O prestador tem'} até {dataHora(new Date(prazoResposta(pedido)!))}
            {souPrestador ? '. Depois disso o pedido expira.' : ' para responder.'}
          </Texto>
        )}
        {statusDesfeitos.includes(pedido.status) ? (
          <Texto cor={cores.perigo}>
            {statusLabel(pedido.status, pedido.tipo)} às {hora(pedido.tempos[pedido.status])}
          </Texto>
        ) : (
          <LinhaDoTempo p={pedido} />
        )}
        <RegistroPresenca rotulo="Check-in" p={presenca.checkin} />
        <RegistroPresenca rotulo="Check-out" p={presenca.checkout} />
      </Cartao>

      {/* Prestador: pet, endereço, alertas e saúde num cartão só (ordem em que ele decide aceitar). */}
      {souPrestador && (
        <CartaoPetPedido
          pet={pedido.pet}
          outros={pedido.outrosPets ?? []}
          recadoTutor={pedido.observacoes || undefined}
          local={
            ativo(pedido.status) && !(pedido.tipo === 'petsitter' && pedido.entrega === 'tutor')
              ? {
                  rotulo: pedido.tipo === 'transporte' ? 'BUSCAR O PET EM' : pedido.tipo === 'petsitter' ? 'BUSCAR E DEVOLVER O PET EM' : 'ONDE',
                  texto: privado?.endereco || pedido.bairro,
                  acao: privado?.endereco ? 'Abrir no mapa' : 'Endereço completo após o aceite · ver região',
                  onPress: () => abrirNoMapa(privado?.endereco || pedido.bairro),
                }
              : null
          }
        />
      )}

      {/* Pet (e pet shop no transporte) */}
      {(!souPrestador || pedido.petShopNome) && (
        <Cartao style={{ gap: 12 }}>
          {!souPrestador && (
          <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={52} />
            <View style={{ flex: 1 }}>
              <Texto negrito>{pedido.pet.nome}</Texto>
              <Texto suave tamanho={13}>
                {pedido.pet.raca} · {pedido.pet.pesoKg} kg
              </Texto>
            </View>
          </View>
          {(pedido.outrosPets ?? []).map((o) => (
            <View key={o.nome} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 12 }}>
              <FotoPet foto={o.foto} especie={o.especie} tamanho={44} />
              <View style={{ flex: 1 }}>
                <Texto negrito>{o.nome}</Texto>
                <Texto suave tamanho={13}>
                  {o.raca} · {o.pesoKg} kg{o.temperamento ? ` · ${o.temperamento}` : ''}
                </Texto>
                {o.observacoes ? <Texto suave tamanho={13}>{o.observacoes}</Texto> : null}
              </View>
            </View>
          ))}
          </>
          )}
          {pedido.petShopNome && (
            <View style={souPrestador ? { gap: 4 } : { borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 12, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="storefront" size={20} color={cores.azul} />
                <Texto negrito>{pedido.petShopNome}</Texto>
              </View>
              {pedido.servicoPetShop && (
                <Texto tamanho={14}>
                  {textoServicosPetShop(servicosDoPedido(pedido), pedido.nomesServicos)}
                  {pedido.valorPetShop != null ? ` · ${brl(pedido.valorPetShop)} (pago no local)` : ''}
                </Texto>
              )}
              {shop && <Nota nota={shop.avaliacao} />}
              {shop && (
                <Texto suave tamanho={13}>
                  {shop.endereco}
                </Texto>
              )}
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 6, flexWrap: 'wrap' }}>
                <Link onPress={() => router.push({ pathname: '/petshop/[id]', params: { id: pedido.petShopId!, ver: '1' } })}>Ver detalhes do Pet Shop</Link>
                {shop && (
                  <Link onPress={() => abrirNoMapa(`${shop.nome} ${shop.endereco}`)}>
                    Ver localização
                  </Link>
                )}
              </View>
            </View>
          )}
        </Cartao>
        )}

      {!souPrestador && pedido.observacoes ? (
        <Cartao style={{ backgroundColor: cores.avisoClaro, borderColor: cores.avisoClaro }}>
          <Texto negrito>Observações do tutor</Texto>
          <Texto>{pedido.observacoes}</Texto>
        </Cartao>
      ) : null}

      {/* Hospedagem com o tutor levando: o endereço do cuidador, liberado no aceite. */}
      {pedido.tipo === 'petsitter' && pedido.entrega === 'tutor' && ativo(pedido.status) && (
        <Cartao>
          <Pressable
            disabled={!pedido.enderecoCuidador}
            onPress={() => pedido.enderecoCuidador && abrirNoMapa(pedido.enderecoCuidador)}
            accessibilityRole="link"
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.roxoClaro, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="home" size={18} color={cores.roxo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: cores.textoSuave }}>
                {souPrestador ? 'O TUTOR TRAZ O PET ATÉ VOCÊ' : 'LEVE O PET ATÉ A CASA DO CUIDADOR'}
              </Text>
              <Text style={{ color: cores.texto, fontSize: 15, lineHeight: 21 }}>
                {pedido.enderecoCuidador ?? 'Endereço liberado quando o cuidador aceitar'}
              </Text>
              {pedido.enderecoCuidador ? (
                <Text style={{ color: cores.primaria, fontSize: 13, fontWeight: '700', marginTop: 2 }}>Abrir no mapa</Text>
              ) : null}
            </View>
            {pedido.enderecoCuidador ? <Ionicons name="navigate-outline" size={20} color={cores.primaria} /> : null}
          </Pressable>
        </Cartao>
      )}

      {/* Onde: endereço completo depois do aceite; antes, só a região (bairro). */}
      {!souPrestador && ativo(pedido.status) && !(pedido.tipo === 'petsitter' && pedido.entrega === 'tutor') && (
        <Cartao>
          <Pressable
            onPress={() => abrirNoMapa(privado?.endereco || pedido.bairro)}
            accessibilityRole="link"
            accessibilityLabel={`Abrir ${privado?.endereco || pedido.bairro} no mapa`}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="location" size={18} color={cores.primaria} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: cores.textoSuave }}>{pedido.tipo === 'transporte' ? 'BUSCAR O PET EM' : pedido.tipo === 'petsitter' ? 'BUSCAR E DEVOLVER O PET EM' : 'ONDE'}</Text>
              <Text style={{ color: cores.texto, fontSize: 15, lineHeight: 21 }}>{privado?.endereco || pedido.bairro}</Text>
              <Text style={{ color: cores.primaria, fontSize: 13, fontWeight: '700', marginTop: 2 }}>
                {privado?.endereco ? 'Abrir no mapa' : souPrestador ? 'Endereço completo após aceitar · ver região' : 'Ver região no mapa'}
              </Text>
            </View>
            <Ionicons name="navigate-outline" size={20} color={cores.primaria} />
          </Pressable>
        </Cartao>
      )}

      {privado && (
        <Cartao>
          <Subtitulo>Contato</Subtitulo>
          {souPrestador ? (
            <>
              {privado.telefone ? (
                <Link onPress={() => Linking.openURL(`tel:${privado.telefone}`)}>
                  Ligar para {pedido.tutorNome.split(' ')[0]}: {privado.telefone}
                </Link>
              ) : null}
            </>
          ) : (
            <Texto suave>Seu endereço e telefone foram liberados para {pedido.prestadorNome.split(' ')[0]}.</Texto>
          )}
        </Cartao>
      )}

      {souTutor && pedido.status === 'concluido' && !pedido.avaliado && (
        <Cartao style={{ gap: 10 }}>
          <Subtitulo>Como foi com {pedido.prestadorNome.split(' ')[0]}?</Subtitulo>
          <Chips valor={nota} onChange={setNota} opcoes={['1', '2', '3', '4', '5'].map((n) => ({ valor: n, rotulo: `${n} ★` }))} />
          <Campo value={comentario} onChangeText={setComentario} multiline placeholder="Conte como foi (opcional)" maxLength={500} />
          <Botao titulo="Enviar avaliação" carregando={ocupado} onPress={avaliar} />
        </Cartao>
      )}
      {souTutor && pedido.status === 'concluido' && pedido.tipo === 'transporte' && pedido.petShopId && <CartaoAvaliarLoja pedido={pedido} />}
      {serie.length > 1 && (
        <Cartao style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="repeat" size={20} color={cores.primaria} />
            <Subtitulo>Série de {serie.length} passeios</Subtitulo>
          </View>
          {serie.map((p) => (
            <Pressable key={p.id} onPress={() => p.id !== pedido.id && router.push(`/pedido/${p.id}`)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Texto negrito={p.id === pedido.id} tamanho={14}>
                {p.agendadoPara.toDate().toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} · {hora(p.agendadoPara)}
              </Texto>
              <SeloStatus status={p.status} />
            </Pressable>
          ))}
          {souPrestador && pendentesSerie.length > 1 && (
            <>
              <Botao
                titulo={`Aceitar os ${pendentesSerie.length} pendentes`}
                carregando={ocupado}
                onPress={() => emLote(aceitarSerie, pendentesSerie, `Aceitar ${pendentesSerie.length} passeios com ${pedido.pet.nome}?`)}
              />
              <Botao
                titulo={`Recusar os ${pendentesSerie.length}`}
                variante="perigoContorno"
                onPress={() => emLote(recusarSerie, pendentesSerie, `Recusar ${pendentesSerie.length} passeios?`)}
              />
            </>
          )}
          {souTutor && futurosSerie.length > 1 && (
            <Botao
              titulo={`Cancelar os próximos ${futurosSerie.length}`}
              variante="perigoContorno"
              onPress={() => emLote(cancelarSerie, futurosSerie, `Cancelar os próximos ${futurosSerie.length} passeios desta série?`)}
            />
          )}
        </Cartao>
      )}
      {meuProblema ? (
        <Cartao style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="flag" size={18} color={cores.perigo} />
            <Texto negrito>
              Problema relatado: {categoriaLabel[meuProblema.categoria]} · {statusProblemaLabel[meuProblema.status]}
            </Texto>
          </View>
          {meuProblema.resposta ? <Texto>Resposta da equipe: {meuProblema.resposta}</Texto> : <Texto suave>Nossa equipe vai responder por aqui.</Texto>}
        </Cartao>
      ) : (
        (souTutor || souPrestador) && pedido.status !== 'aguardando' && (
          <Link cor={cores.perigo} onPress={() => router.push(`/problema/${pedido.id}`)}>
            Relatar um problema
          </Link>
        )
      )}
      {souTutor && !ativo(pedido.status) && (
        <Botao
          titulo="Repetir este pedido"
          variante="secundario"
          icone={<Ionicons name="repeat" size={18} color={cores.primaria} />}
          onPress={() => router.push(repetirPedido(pedido))}
        />
      )}
      {souTutor && pedido.avaliado && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
          <Ionicons name="checkmark-circle" size={18} color={cores.sucesso} />
          <Texto suave>Você já avaliou este serviço.</Texto>
        </View>
      )}

    </Tela>
  );
}
