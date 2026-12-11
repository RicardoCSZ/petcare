import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ACAO_LOJA } from '@/components/agendamento-loja';
import { FormLoja, Pilula } from '@/components/loja-ui';
import { Carregando, Subtitulo, Tela, Texto, cores, raio, type NomeIcone } from '@/components/ui';
import { FotoPet } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { abertoAgora } from '@/lib/agenda';
import { PROXIMA_ETAPA_LOJA, agendamentoAtivo, mudarAgendamento, watchAgendamentosLoja } from '@/lib/agendamentos';
import { mudarStatus, watchPedidosLoja } from '@/lib/api';
import { brl, statusFinais } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { STATUS_LOJA, completarGeoLoja, lojaAprovada, lojaPausada, pausarAgenda, watchMinhaLoja } from '@/lib/lojas';
import { ehNovo, useAgendaVistaEm } from '@/lib/novidades-loja';
import { confirm, notify } from '@/lib/notify';
import type { AgendamentoLoja, Pedido, PetResumo } from '@/lib/types';

/** Pet shop — Início: situação da loja e os pets que estão chegando. Cadastro na primeira vez. */
export default function InicioLoja() {
  const { user, perfil, loading } = useAuth();
  const loja = useWatch(watchMinhaLoja, user ? [user.uid] : null);
  const pedidos = useWatch(watchPedidosLoja, user ? [user.uid] : null);
  const levados = useWatch(watchAgendamentosLoja, user ? [user.uid] : null);
  const vistaEm = useAgendaVistaEm(user?.uid);
  const [pausando, setPausando] = useState(false);
  // Loja antiga sem coordenada: completa uma vez (a distância aparece na lista do tutor).
  const semGeo = !!loja && !loja.geo;
  useEffect(() => {
    if (semGeo && loja) void completarGeoLoja(loja).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semGeo]);

  if (loading || (user && loja === undefined)) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop') return <Redirect href="/" />;
  // Primeira vez: cadastro da loja (sem menu até terminar).
  if (!loja) return <FormLoja uid={user.uid} loja={null} onFim={() => {}} />;

  const st = STATUS_LOJA[loja.status ?? 'aprovado'];
  const aprovada = lojaAprovada(loja);
  // Transportes com motorista + agendamentos em que o tutor leva o pet, juntos por horário.
  const itens: ItemAgenda[] = [
    ...(pedidos ?? [])
      .filter((p) => !statusFinais.includes(p.status))
      .map((p) => ({ id: p.id, rota: 'pedido' as const, pet: p.pet, quando: p.agendadoPara.toMillis(), status: p.status as string, motorista: true, novo: ehNovo(p.tempos.aguardando, vistaEm), pedido: p })),
    ...(levados ?? [])
      .filter(agendamentoAtivo)
      .map((a) => ({ id: a.id, rota: 'agendamento' as const, pet: a.pet, quando: a.agendadoPara.toMillis(), status: a.status as string, motorista: false, novo: ehNovo(a.criadoEm, vistaEm), agendamento: a })),
  ].sort((x, y) => x.quando - y.quando);
  const novos = itens.filter((i) => i.novo).length;
  const naLoja = itens.filter((i) => i.status === 'no_petshop' || i.status === 'servico_iniciado').length;
  const prontos = itens.filter((i) => i.status === 'pronto_retorno').length;
  const proximos = itens.length - naLoja - prontos;
  const aberta = abertoAgora(loja.semana, new Date());
  const cor = cores.azul;
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

  return (
    <Tela>
      {/* Boas-vindas com a situação da loja */}
      <LinearGradient colors={['#4C8DF0', '#2F6FDB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: '#DCE8FB', fontSize: 13 }}>{hoje.replace(/^./, (c) => c.toUpperCase())}</Text>
            <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 22, fontWeight: '800' }} numberOfLines={2}>
              {loja.nome}
            </Text>
          </View>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="storefront" size={26} color="#fff" />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pilula icone={st.icone} texto={st.rotulo} cor={st.cor} fundo="#fff" />
          {aberta != null && <Pilula icone={aberta ? 'storefront' : 'moon'} texto={aberta ? 'Aberta agora' : 'Fechada agora'} cor={aberta ? cores.sucesso : cores.textoSuave} fundo="#fff" />}
          {loja.avaliacoes ? <Pilula icone="star" texto={`${loja.avaliacao?.toFixed(1).replace('.', ',')} · ${loja.avaliacoes}`} cor={cores.aviso} fundo="#fff" /> : null}
        </View>
      </LinearGradient>

      {!aprovada && (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: st.fundo, borderRadius: raio.g, padding: 14 }}>
          <Ionicons name={st.icone} size={26} color={st.cor} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: st.cor }}>{st.rotulo}</Text>
            <Text style={{ color: cores.texto, fontSize: 13, lineHeight: 18 }}>{st.texto}</Text>
            {loja.status === 'recusado' && loja.motivo ? <Text style={{ color: cores.perigo, fontWeight: '700', marginTop: 4 }}>Motivo: {loja.motivo}</Text> : null}
          </View>
        </View>
      )}

      {/* Agenda pausada: aviso e reabrir num toque. */}
      {lojaPausada(loja) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.avisoClaro, borderRadius: raio.g, padding: 14 }}>
          <Ionicons name="pause-circle" size={26} color={cores.aviso} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: cores.texto }}>Agenda pausada{loja.pausaMotivo ? ` · ${loja.pausaMotivo}` : ''}</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>
              Novos agendamentos só a partir de {loja.pausadoAte!.toDate().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          <Pressable
            onPress={() => void pausarAgenda(loja.id, null).catch(() => notify('Erro', 'Não foi possível reabrir. Tente de novo.'))}
            accessibilityRole="button"
            style={({ pressed }) => ({ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: cores.aviso, fontWeight: '800' }}>Reabrir</Text>
          </Pressable>
        </View>
      )}
      {pausando && <PausarAgenda lojaId={loja.id} onFim={() => setPausando(false)} />}

      {aprovada && (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Numero valor={proximos} rotulo="Agendados" icone="calendar-outline" cor={cor} novos={novos} />
            <Numero valor={naLoja} rotulo="Na loja agora" icone="paw-outline" cor={cores.sucesso} />
            <Numero valor={prontos} rotulo="Prontos" icone="checkmark-done-outline" cor={cores.aviso} />
          </View>

          {novos > 0 && (
            <Pressable
              onPress={() => router.navigate('/loja-agenda')}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.perigoClaro, borderRadius: raio.m, padding: 12 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cores.perigo }} />
              <Text style={{ flex: 1, color: cores.perigo, fontWeight: '800' }}>
                {novos === 1 ? '1 agendamento novo' : `${novos} agendamentos novos`}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={cores.perigo} />
            </Pressable>
          )}

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Subtitulo>Próximos pets</Subtitulo>
              {itens.length > 0 && (
                <Pressable onPress={() => router.navigate('/loja-agenda')} accessibilityRole="link" hitSlop={8}>
                  <Text style={{ color: cor, fontWeight: '700' }}>Ver agenda</Text>
                </Pressable>
              )}
            </View>
            {itens.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 22 }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="calendar-clear-outline" size={26} color={cor} />
                </View>
                <Text style={{ fontWeight: '800', color: cores.texto }}>Agenda livre por enquanto</Text>
                <Texto suave centro tamanho={13}>
                  Quando um tutor agendar na sua loja, o pet aparece aqui e você recebe um aviso.
                </Texto>
              </View>
            ) : (
              <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
                {itens.slice(0, 5).map((i, n) => (
                  <LinhaPet key={i.id} item={i} primeiro={n === 0} />
                ))}
              </View>
            )}
          </View>

          <CartaoFaturamento pedidos={pedidos ?? []} levados={levados ?? []} />
        </>
      )}

      {/* Atalhos */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {!lojaPausada(loja) && <AtalhoGrande icone="pause-circle-outline" titulo="Pausar agenda" onPress={() => setPausando(true)} />}
        <AtalhoGrande icone="star-outline" titulo="Avaliações" onPress={() => router.navigate('/loja-dados')} />
        <AtalhoGrande icone="pricetags-outline" titulo="Serviços e preços" onPress={() => router.navigate('/loja-dados')} />
        <AtalhoGrande icone="eye-outline" titulo="Ver como o tutor vê" onPress={() => router.push({ pathname: '/petshop/[id]', params: { id: loja.id, ver: '1' } })} />
      </View>
    </Tela>
  );
}

function AtalhoGrande({ icone, titulo, onPress }: { icone: NomeIcone; titulo: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        minHeight: 84,
        backgroundColor: '#fff',
        borderRadius: raio.g,
        borderWidth: 1,
        borderColor: cores.borda,
        padding: 14,
        gap: 8,
        opacity: pressed ? 0.7 : 1,
      })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cores.azul} />
      </View>
      <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 14 }}>{titulo}</Text>
    </Pressable>
  );
}

type ItemAgenda = {
  id: string;
  rota: 'pedido' | 'agendamento';
  pet: PetResumo;
  quando: number;
  status: string;
  motorista: boolean;
  novo: boolean;
  pedido?: Pedido;
  agendamento?: AgendamentoLoja;
};

/** Situação do pet na loja, em poucas palavras e com a cor certa. */
function situacaoNaLoja(status: string): { texto: string; cor: string; fundo: string } {
  if (status === 'no_petshop') return { texto: 'Chegou', cor: cores.sucesso, fundo: '#E3F3EC' };
  if (status === 'servico_iniciado') return { texto: 'Em atendimento', cor: cores.sucesso, fundo: '#E3F3EC' };
  if (status === 'pronto_retorno') return { texto: 'Pronto', cor: cores.aviso, fundo: cores.avisoClaro };
  if (status === 'a_caminho' || status === 'em_andamento') return { texto: 'A caminho', cor: cores.azul, fundo: cores.azulClaro };
  return { texto: 'Agendado', cor: cores.textoSuave, fundo: cores.fundo };
}

function quandoCurto(ms: number) {
  const d = new Date(ms);
  const hoje = new Date();
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
  const hh = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return `Hoje, ${hh}`;
  if (d.toDateString() === amanha.toDateString()) return `Amanhã, ${hh}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hh}`;
}

/** Nome curto da próxima etapa, para caber no botão da linha. */
const ETAPA_CURTA: Record<string, string> = { agendado: 'Chegou', no_petshop: 'Iniciar', servico_iniciado: 'Pronto', pronto_retorno: 'Entregue' };

/** Linha do pet com a próxima etapa num toque (e cancelar, se ainda não chegou). */
function LinhaPet({ item: i, primeiro }: { item: ItemAgenda; primeiro?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const sit = situacaoNaLoja(i.status);
  const etapaAg = i.agendamento ? PROXIMA_ETAPA_LOJA[i.agendamento.status] : undefined;
  const etapaPed = i.pedido ? ACAO_LOJA[i.pedido.status] : undefined;
  const rotulo = etapaAg || etapaPed ? ETAPA_CURTA[i.status] : undefined;
  const podeCancelar = i.agendamento?.status === 'agendado';
  const abrir = () =>
    router.push(i.rota === 'pedido' ? { pathname: '/loja-pedido/[id]', params: { id: i.id } } : { pathname: '/agendamento-loja/[id]', params: { id: i.id } });

  async function rodar(f: () => Promise<unknown>) {
    setOcupado(true);
    try {
      await f();
    } catch {
      notify('Erro', 'Não foi possível atualizar. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }
  const avancar = () =>
    rodar(() =>
      i.agendamento && etapaAg ? mudarAgendamento(i.agendamento, etapaAg.para, 'loja') : i.pedido && etapaPed ? mudarStatus(i.pedido, etapaPed.para) : Promise.resolve(),
    );
  async function cancelar() {
    if (!i.agendamento) return;
    const ok = await confirm('Cancelar agendamento', `Cancelar ${i.pet.nome} (${quandoCurto(i.quando)})? O tutor recebe um aviso.`, 'Cancelar agendamento');
    if (ok) await rodar(() => mudarAgendamento(i.agendamento!, 'cancelado', 'loja'));
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 10, borderTopWidth: primeiro ? 0 : 1, borderTopColor: cores.borda }}>
      <Pressable
        onPress={abrir}
        accessibilityRole="button"
        accessibilityLabel={`${i.pet.nome}, ${quandoCurto(i.quando)}, ${sit.texto}${i.novo ? ', novo' : ''}. Abrir detalhes`}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 64, opacity: pressed ? 0.6 : 1 })}>
        <View>
          <FotoPet foto={i.pet.foto} especie={i.pet.especie} tamanho={42} />
          {i.novo && <View style={{ position: 'absolute', top: -2, right: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: cores.perigo, borderWidth: 2, borderColor: '#fff' }} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }} numberOfLines={1}>
            {i.pet.nome}
          </Text>
          <Text style={{ color: cores.textoSuave, fontSize: 12 }} numberOfLines={1}>
            {quandoCurto(i.quando)} · {i.motorista ? 'motorista' : 'tutor traz'}
          </Text>
          <Text style={{ color: sit.cor, fontSize: 12, fontWeight: '700' }}>{sit.texto}</Text>
        </View>
      </Pressable>
      {podeCancelar && (
        <Pressable
          onPress={cancelar}
          disabled={ocupado}
          accessibilityRole="button"
          accessibilityLabel={`Cancelar agendamento de ${i.pet.nome}`}
          hitSlop={4}
          style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.perigoClaro, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Ionicons name="close" size={20} color={cores.perigo} />
        </Pressable>
      )}
      {rotulo ? (
        <Pressable
          onPress={avancar}
          disabled={ocupado}
          accessibilityRole="button"
          accessibilityLabel={`${rotulo}: ${i.pet.nome}`}
          style={({ pressed }) => ({ minWidth: 84, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: cores.azul, alignItems: 'center', justifyContent: 'center', opacity: pressed || ocupado ? 0.6 : 1 })}>
          {ocupado ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{rotulo}</Text>}
        </Pressable>
      ) : (
        <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
      )}
    </View>
  );
}

/** Faturamento do mês (serviços concluídos, cobrados na loja) e a comparação com o mês anterior. */
function CartaoFaturamento({ pedidos, levados }: { pedidos: Pedido[]; levados: AgendamentoLoja[] }) {
  const agora = new Date();
  const ini = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime();
  const iniAnt = new Date(agora.getFullYear(), agora.getMonth() - 1, 1).getTime();
  const feitos = [
    ...pedidos.filter((p) => p.status === 'concluido' && p.valorPetShop != null).map((p) => ({ quando: p.agendadoPara.toMillis(), valor: p.valorPetShop! })),
    ...levados.filter((a) => a.status === 'concluido').map((a) => ({ quando: a.agendadoPara.toMillis(), valor: a.valorPetShop })),
  ];
  const doMes = feitos.filter((f) => f.quando >= ini);
  const doAnt = feitos.filter((f) => f.quando >= iniAnt && f.quando < ini);
  const total = doMes.reduce((s, f) => s + f.valor, 0);
  const totalAnt = doAnt.reduce((s, f) => s + f.valor, 0);
  const variacao = totalAnt ? Math.round(((total - totalAnt) / totalAnt) * 100) : null;
  const mes = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long' });
  const subiu = (variacao ?? 0) >= 0;

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#E3F3EC', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="trending-up" size={18} color={cores.sucesso} />
        </View>
        <Text style={{ flex: 1, fontWeight: '800', color: cores.texto, fontSize: 15 }}>Faturamento de {mes(agora)}</Text>
        {variacao != null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: subiu ? '#E3F3EC' : cores.perigoClaro, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Ionicons name={subiu ? 'arrow-up' : 'arrow-down'} size={12} color={subiu ? cores.sucesso : cores.perigo} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: subiu ? cores.sucesso : cores.perigo }}>{Math.abs(variacao)}%</Text>
          </View>
        )}
      </View>
      <Text style={{ fontSize: 28, fontWeight: '800', color: cores.texto }}>{brl(total)}</Text>
      <Text style={{ fontSize: 13, color: cores.textoSuave }}>
        {doMes.length} atendimento{doMes.length === 1 ? '' : 's'}
        {doMes.length ? ` · ticket médio ${brl(Math.round(total / doMes.length))}` : ''}
        {totalAnt ? ` · ${mes(new Date(iniAnt))}: ${brl(totalAnt)}` : ''}
      </Text>
      <Texto suave tamanho={11}>
        Soma dos serviços concluídos pelo Petrilha, pelo preço cadastrado (cobrado na loja).
      </Texto>
    </View>
  );
}

/** Opções rápidas para pausar a agenda (feriado, lotação). */
function PausarAgenda({ lojaId, onFim }: { lojaId: string; onFim: () => void }) {
  const [salvando, setSalvando] = useState(false);
  const meiaNoite = (dias: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + dias);
    return d;
  };
  const opcoes = [
    { rotulo: 'Fechar o resto de hoje', ate: meiaNoite(1), motivo: 'Fechado hoje' },
    { rotulo: 'Fechar hoje e amanhã', ate: meiaNoite(2), motivo: 'Fechado' },
    { rotulo: 'Agenda cheia por 3 dias', ate: meiaNoite(3), motivo: 'Agenda cheia' },
    { rotulo: 'Pausar por 7 dias', ate: meiaNoite(7), motivo: 'Em pausa' },
  ];
  async function pausar(ate: Date, motivo: string) {
    setSalvando(true);
    try {
      await pausarAgenda(lojaId, ate, motivo);
      onFim();
    } catch {
      notify('Erro', 'Não foi possível pausar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 2, borderColor: cores.aviso, padding: 14, gap: 8 }}>
      <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>Pausar novos agendamentos</Text>
      <Texto suave tamanho={13}>
        Quem já está agendado continua. Os tutores só conseguem marcar depois da pausa.
      </Texto>
      {opcoes.map((o) => (
        <Pressable
          key={o.rotulo}
          disabled={salvando}
          onPress={() => pausar(o.ate, o.motivo)}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: raio.m, backgroundColor: pressed ? cores.avisoClaro : cores.fundo })}>
          <Ionicons name="pause-circle-outline" size={20} color={cores.aviso} />
          <Text style={{ flex: 1, color: cores.texto, fontWeight: '600' }}>{o.rotulo}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 12 }}>até {o.ate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</Text>
        </Pressable>
      ))}
      <Pressable onPress={onFim} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
        <Text style={{ color: cores.textoSuave, fontWeight: '700' }}>Agora não</Text>
      </Pressable>
    </View>
  );
}

function Numero({ valor, rotulo, icone, cor, novos = 0 }: { valor: number; rotulo: string; icone: NomeIcone; cor: string; novos?: number }) {
  return (
    <Pressable
      onPress={() => router.navigate('/loja-agenda')}
      accessibilityRole="button"
      accessibilityLabel={`${valor} ${rotulo}`}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 2, backgroundColor: cores.fundo, borderRadius: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icone} size={18} color={cor} />
      <Text style={{ fontSize: 22, fontWeight: '800', color: valor ? cores.texto : cores.textoSuave }}>{valor}</Text>
      <Text style={{ fontSize: 12, color: cores.textoSuave, textAlign: 'center' }}>{rotulo}</Text>
      {novos > 0 && (
        <View
          accessibilityLabel={`${novos} novo(s)`}
          style={{ position: 'absolute', top: -6, right: -6, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: cores.perigo, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{novos}</Text>
        </View>
      )}
    </Pressable>
  );
}

