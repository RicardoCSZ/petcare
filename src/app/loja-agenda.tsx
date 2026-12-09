import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ACAO_LOJA, ESPECIE, PORTE, seloLoja } from '@/components/agendamento-loja';
import { ContatoTutor } from '@/components/contato-tutor';
import { Abas, Avatar, Botao, Carregando, Selo, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { PROXIMA_ETAPA_LOJA, agendamentoAtivo, mudarAgendamento, servicosDoAgendamento, statusAgendamentoLabel, watchAgendamentosLoja } from '@/lib/agendamentos';
import { mudarStatus, watchPedidosLoja } from '@/lib/api';
import { brl, emojiServico, hora, nomeServico, servicosDoPedido, statusFinais } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { ehNovo, marcarAgendaVista, useAgendaVistaEm } from '@/lib/novidades-loja';
import { watchMinhaLoja } from '@/lib/lojas';
import { notify } from '@/lib/notify';
import { formatarPlaca } from '@/lib/verificacao';
import type { Agenda, AgendamentoLoja, Pedido } from '@/lib/types';

type Aba = 'proximos' | 'dia' | 'historico';

const inicioDoDia = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

function rotuloDia(ms: number, hoje: number) {
  const dias = Math.round((inicioDoDia(ms) - hoje) / 86_400_000);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias === -1) return 'Ontem';
  const t = new Date(ms).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Pet shop: pets que os motoristas trazem para a loja, por dia, com as etapas que a loja marca. */
export default function AgendaLoja() {
  const { user, perfil, loading } = useAuth();
  const pedidos = useWatch(watchPedidosLoja, user ? [user.uid] : null);
  // Agendamentos em que o próprio tutor traz o pet (sem motorista).
  const levados = useWatch(watchAgendamentosLoja, user ? [user.uid] : null);
  const [aba, setAba] = useState<Aba>('proximos');
  const [hoje] = useState(() => inicioDoDia(Date.now()));
  const loja = useWatch(watchMinhaLoja, user ? [user.uid] : null);
  // Linha do tempo: dias a partir de hoje (0 = hoje).
  const [dia, setDia] = useState(0);
  // Enquanto a agenda está aberta, os que chegaram desde a última visita aparecem como novos;
  // ao sair, tudo conta como visto (some a bolinha vermelha do painel).
  const vistaEm = useAgendaVistaEm(user?.uid);
  const uid = user?.uid;
  useEffect(() => () => void (uid && marcarAgendaVista(uid)), [uid]);

  if (loading) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop') return <Redirect href="/" />;
  if (!pedidos || !levados) return <Carregando />;

  // Transportes (motorista) e agendamentos em que o tutor traz o pet, juntos por horário.
  type Item = { tipo: 'pedido'; p: Pedido } | { tipo: 'levado'; a: AgendamentoLoja };
  const itens: Item[] = [...pedidos.map((p) => ({ tipo: 'pedido' as const, p })), ...levados.map((a) => ({ tipo: 'levado' as const, a }))];
  const quando = (i: Item) => (i.tipo === 'pedido' ? i.p.agendadoPara : i.a.agendadoPara).toMillis();
  const emAberto = (i: Item) => (i.tipo === 'pedido' ? !statusFinais.includes(i.p.status) : agendamentoAtivo(i.a));
  const naLojaAgora = (i: Item) => ['no_petshop', 'servico_iniciado', 'pronto_retorno'].includes(i.tipo === 'pedido' ? i.p.status : i.a.status);
  const ativos = itens.filter(emAberto).sort((x, y) => quando(x) - quando(y));
  const historico = itens.filter((i) => !emAberto(i)).sort((x, y) => quando(y) - quando(x));
  const lista = aba === 'proximos' ? ativos : historico;
  const naLoja = ativos.filter(naLojaAgora).length;
  const deHoje = ativos.filter((i) => inicioDoDia(quando(i)) === hoje).length;

  // Agrupa por dia, na ordem da lista.
  const grupos: { dia: string; itens: Item[] }[] = [];
  for (const i of lista) {
    const dia = rotuloDia(quando(i), hoje);
    const ult = grupos[grupos.length - 1];
    if (ult?.dia === dia) ult.itens.push(i);
    else grupos.push({ dia, itens: [i] });
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Resumo numero={deHoje} texto="hoje" icone="calendar" />
        <Resumo numero={naLoja} texto="na loja agora" icone="storefront" />
      </View>
      <Abas
        opcoes={[
          { valor: 'proximos', rotulo: `Próximos (${ativos.length})` },
          { valor: 'dia', rotulo: 'Por hora' },
          { valor: 'historico', rotulo: 'Histórico' },
        ]}
        valor={aba}
        onChange={setAba}
      />
      {aba === 'dia' && (
        <LinhaDoTempo
          itens={itens.map((i) => ({ item: i, quando: quando(i) }))}
          semana={loja?.semana}
          inicio={new Date(new Date(hoje).getFullYear(), new Date(hoje).getMonth(), new Date(hoje).getDate() + dia).getTime()}
          rotulo={rotuloDia(new Date(new Date(hoje).getFullYear(), new Date(hoje).getMonth(), new Date(hoje).getDate() + dia).getTime(), hoje)}
          onDia={(d) => setDia((x) => Math.max(0, x + d))}
          podeVoltar={dia > 0}
        />
      )}
      {aba !== 'dia' && grupos.length === 0 && (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 32 }}>
          <Ionicons name={aba === 'proximos' ? 'calendar-outline' : 'time-outline'} size={40} color={cores.textoSuave} />
          <Texto suave centro>
            {aba === 'proximos'
              ? 'Nenhum pet agendado. Quando um tutor agendar na sua loja (levando o pet ou com motorista), aparece aqui.'
              : 'Os atendimentos encerrados aparecem aqui.'}
          </Texto>
        </View>
      )}
      {aba !== 'dia' && grupos.map((g) => (
        <View key={g.dia} style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase', letterSpacing: 0.5 }}>{g.dia}</Text>
          {g.itens.map((i) =>
            i.tipo === 'pedido' ? (
              <CartaoAgendamento key={i.p.id} pedido={i.p} novo={aba === 'proximos' && ehNovo(i.p.tempos.aguardando, vistaEm)} />
            ) : (
              <CartaoLevado key={i.a.id} agendamento={i.a} novo={aba === 'proximos' && ehNovo(i.a.criadoEm, vistaEm)} />
            ),
          )}
        </View>
      ))}
    </Tela>
  );
}

function Resumo({ numero, texto, icone }: { numero: number; texto: string; icone: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cores.primaria} />
      </View>
      <View>
        <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{numero}</Text>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>{texto}</Text>
      </View>
    </View>
  );
}

function CartaoAgendamento({ pedido: p, novo }: { pedido: Pedido; novo?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const selo = seloLoja(p);
  const acao = ACAO_LOJA[p.status];
  const pet = p.pet;
  const encerrado = statusFinais.includes(p.status);

  async function avancar() {
    if (!acao) return;
    setOcupado(true);
    try {
      await mudarStatus(p, acao.para);
    } catch {
      notify('Erro', 'Não foi possível atualizar. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  const detalhes = [ESPECIE[pet.especie], pet.raca, PORTE[pet.porte], pet.pesoKg ? `${pet.pesoKg} kg` : null].filter(Boolean).join(' · ');
  const cuidados = [pet.necessidadesEspeciais, pet.observacoes].filter((x): x is string => !!x && !!x.trim());

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: novo ? 2 : 1, borderColor: novo ? cores.perigo : cores.borda, overflow: 'hidden', opacity: encerrado ? 0.75 : 1 }}>
      {novo && <FaixaNovo />}
      {/* Topo abre os detalhes (o botão da etapa fica fora: botão dentro de botão não vale). */}
      <Pressable
        onPress={() => router.push({ pathname: '/loja-pedido/[id]', params: { id: p.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Detalhes de ${pet.nome}`}
        style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }}>{hora(p.agendadoPara)}</Text>
          <Avatar foto={pet.foto} nome={pet.nome} tamanho={48} icone="paw" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
            {pet.nome}
          </Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }}>{detalhes}</Text>
          <Selo texto={selo.texto} cor={selo.cor} fundo={selo.fundo} />
        </View>
        <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} style={{ alignSelf: 'center' }} />
      </Pressable>

      <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {servicosDoPedido(p).map((s) => (
            <View key={s} style={{ backgroundColor: cores.fundo, borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: cores.texto }}>
                {emojiServico(s)} {nomeServico(s, p.nomesServicos)}
              </Text>
            </View>
          ))}
          {p.valorPetShop != null && (
            <Text style={{ fontSize: 13, fontWeight: '800', color: cores.texto, alignSelf: 'center', marginLeft: 'auto' }}>{brl(p.valorPetShop)}</Text>
          )}
        </View>

        {cuidados.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 8, backgroundColor: cores.avisoClaro, borderRadius: raio.m, padding: 10 }}>
            <Ionicons name="alert-circle-outline" size={16} color={cores.aviso} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, fontSize: 13, color: cores.texto, lineHeight: 18 }}>{cuidados.join(' · ')}</Text>
          </View>
        )}

        {pet.temperamento ? <Info icone="happy-outline" texto={`Temperamento: ${pet.temperamento}`} /> : null}
        <Info icone="person-outline" texto={`Tutor: ${p.tutorNome.split(' ')[0]}`} />
        <Info
          icone="car-outline"
          texto={`Motorista: ${p.prestadorNome.split(' ')[0]}${p.veiculo ? ` · ${p.veiculo.modelo} ${p.veiculo.cor} · ${formatarPlaca(p.veiculo.placa)}` : ''}`}
        />
        {p.observacoes ? <Info icone="chatbox-ellipses-outline" texto={p.observacoes} /> : null}

        {acao && (
          <View style={{ marginTop: 4 }}>
            <Botao titulo={acao.titulo} carregando={ocupado} onPress={avancar} icone={<Ionicons name={acao.icone} size={18} color="#fff" />} />
          </View>
        )}
        {p.status === 'pronto_retorno' && <Texto suave tamanho={12}>O motorista foi avisado para buscar.</Texto>}
        <Text
          onPress={() => router.push({ pathname: '/loja-pedido/[id]', params: { id: p.id } })}
          style={{ color: cores.primaria, fontWeight: '700', fontSize: 13, marginTop: 2 }}>
          Ver detalhes do agendamento ›
        </Text>
      </View>
    </View>
  );
}

/** Agendamento em que o próprio tutor traz o pet: etapas marcadas pela loja. */
function CartaoLevado({ agendamento: a, novo }: { agendamento: AgendamentoLoja; novo?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const proxima = PROXIMA_ETAPA_LOJA[a.status];
  const encerrado = !agendamentoAtivo(a);
  const pet = a.pet;
  const abrir = () => router.push({ pathname: '/agendamento-loja/[id]', params: { id: a.id } });

  async function avancar() {
    if (!proxima) return;
    setOcupado(true);
    try {
      await mudarAgendamento(a, proxima.para, 'loja');
    } catch {
      notify('Erro', 'Não foi possível atualizar. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: novo ? 2 : 1, borderColor: novo ? cores.perigo : cores.borda, overflow: 'hidden', opacity: encerrado ? 0.75 : 1 }}>
      {novo && <FaixaNovo />}
      <Pressable onPress={abrir} accessibilityRole="button" accessibilityLabel={`Detalhes de ${pet.nome}`} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }}>{hora(a.agendadoPara)}</Text>
          <Avatar foto={pet.foto} nome={pet.nome} tamanho={48} icone="paw" />
        </View>
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
            {pet.nome}
          </Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }}>{[ESPECIE[pet.especie], pet.raca, pet.porte ? PORTE[pet.porte] : null].filter(Boolean).join(' · ')}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Selo texto={statusAgendamentoLabel[a.status]} cor={a.status === 'cancelado' ? cores.perigo : cores.primaria} fundo={a.status === 'cancelado' ? cores.perigoClaro : cores.primariaClara} />
            <Selo texto="Tutor traz o pet" icone="walk-outline" cor={cores.roxo} fundo={cores.roxoClaro} />
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} style={{ alignSelf: 'center' }} />
      </Pressable>
      <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {servicosDoAgendamento(a).map((s) => (
            <View key={s} style={{ backgroundColor: cores.fundo, borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: cores.texto }}>
                {emojiServico(s)} {nomeServico(s, a.nomesServicos)}
              </Text>
            </View>
          ))}
          <Text style={{ fontSize: 13, fontWeight: '800', color: cores.texto, alignSelf: 'center', marginLeft: 'auto' }}>{brl(a.valorPetShop)}</Text>
        </View>
        <Info icone="person-outline" texto={`Tutor: ${a.tutorNome.split(' ')[0]}`} />
        {a.observacoes ? <Info icone="chatbox-ellipses-outline" texto={a.observacoes} /> : null}
        {!encerrado && <ContatoTutor agendamentoId={a.id} tutorNome={a.tutorNome} petNome={pet.nome} />}
        {proxima && (
          <View style={{ marginTop: 4 }}>
            <Botao titulo={proxima.titulo} carregando={ocupado} onPress={avancar} />
          </View>
        )}
      </View>
    </View>
  );
}

function Info({ icone, texto }: { icone: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={icone} size={15} color={cores.textoSuave} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, fontSize: 13, color: cores.texto, lineHeight: 19 }}>{texto}</Text>
    </View>
  );
}

/** Faixa vermelha no topo do cartão de um agendamento que chegou desde a última visita. */
function FaixaNovo() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: cores.perigoClaro, paddingHorizontal: 14, paddingVertical: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cores.perigo }} />
      <Text style={{ color: cores.perigo, fontWeight: '800', fontSize: 12 }}>NOVO AGENDAMENTO</Text>
    </View>
  );
}

type ItemDia = { item: { tipo: 'pedido'; p: Pedido } | { tipo: 'levado'; a: AgendamentoLoja }; quando: number };

const minutosDe = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/**
 * Agenda do dia por hora: do horário de abertura ao de fechamento (ou 8h–18h sem horário),
 * com os pets em cada hora e as horas livres à vista, para encaixar atendimentos.
 */
function LinhaDoTempo({
  itens,
  semana,
  inicio,
  rotulo,
  onDia,
  podeVoltar,
}: {
  itens: ItemDia[];
  semana?: Agenda['semana'];
  inicio: number;
  rotulo: string;
  onDia: (d: number) => void;
  podeVoltar: boolean;
}) {
  const fim = inicio + 86_400_000;
  const doDia = itens
    .filter((i) => i.quando >= inicio && i.quando < fim && (i.item.tipo === 'pedido' ? i.item.p.status !== 'cancelado' && i.item.p.status !== 'recusado' && i.item.p.status !== 'expirado' : i.item.a.status !== 'cancelado'))
    .sort((x, y) => x.quando - y.quando);
  const f = semana?.[String(new Date(inicio).getDay()) as keyof Agenda['semana']];
  const horasItens = doDia.map((i) => new Date(i.quando).getHours());
  const h0 = Math.min(f ? Math.floor(minutosDe(f.inicio) / 60) : 8, ...horasItens);
  const h1 = Math.max(f ? Math.ceil(minutosDe(f.fim) / 60) : 18, ...horasItens.map((h) => h + 1));
  const horas = Array.from({ length: Math.max(0, h1 - h0) }, (_, k) => h0 + k);
  const livres = horas.filter((h) => !horasItens.includes(h)).length;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={() => onDia(-1)}
          disabled={!podeVoltar}
          accessibilityRole="button"
          accessibilityLabel="Dia anterior"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: cores.borda, alignItems: 'center', justifyContent: 'center', opacity: podeVoltar ? 1 : 0.35 }}>
          <Ionicons name="chevron-back" size={20} color={cores.texto} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontWeight: '800', fontSize: 16, color: cores.texto }}>{rotulo}</Text>
          <Text style={{ fontSize: 12, color: cores.textoSuave }}>
            {f ? `${f.inicio} às ${f.fim} · ` : ''}
            {doDia.length} pet{doDia.length === 1 ? '' : 's'} · {livres} hora{livres === 1 ? '' : 's'} livre{livres === 1 ? '' : 's'}
          </Text>
        </View>
        <Pressable
          onPress={() => onDia(1)}
          accessibilityRole="button"
          accessibilityLabel="Próximo dia"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: cores.borda, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-forward" size={20} color={cores.texto} />
        </Pressable>
      </View>

      {!f && doDia.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
          <Ionicons name="moon-outline" size={34} color={cores.textoSuave} />
          <Texto suave centro>
            A loja não abre neste dia.
          </Texto>
        </View>
      ) : (
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          {horas.map((h, k) => {
            const naHora = doDia.filter((i) => new Date(i.quando).getHours() === h);
            return (
              <View key={h} style={{ flexDirection: 'row', minHeight: 56, borderTopWidth: k ? 1 : 0, borderTopColor: cores.borda }}>
                <View style={{ width: 58, paddingTop: 10, alignItems: 'center', backgroundColor: cores.fundo }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: naHora.length ? cores.texto : cores.textoSuave }}>{String(h).padStart(2, '0')}:00</Text>
                </View>
                <View style={{ flex: 1, padding: 8, gap: 6, justifyContent: 'center' }}>
                  {naHora.length === 0 ? (
                    <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: raio.m, paddingVertical: 8, alignItems: 'center' }}>
                      <Text style={{ fontSize: 12, color: cores.textoSuave }}>Livre</Text>
                    </View>
                  ) : (
                    naHora.map(({ item, quando }) => <BlocoHora key={item.tipo === 'pedido' ? item.p.id : item.a.id} item={item} quando={quando} />)
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function BlocoHora({ item, quando }: ItemDia) {
  const pet = item.tipo === 'pedido' ? item.p.pet : item.a.pet;
  const servicos = item.tipo === 'pedido' ? servicosDoPedido(item.p).map((s) => nomeServico(s, item.p.nomesServicos)) : servicosDoAgendamento(item.a).map((s) => nomeServico(s, item.a.nomesServicos));
  const selo =
    item.tipo === 'pedido'
      ? seloLoja(item.p)
      : { texto: statusAgendamentoLabel[item.a.status], cor: item.a.status === 'concluido' ? cores.textoSuave : cores.azul, fundo: item.a.status === 'concluido' ? cores.fundo : cores.azulClaro };
  const abrir = () =>
    router.push(item.tipo === 'pedido' ? { pathname: '/loja-pedido/[id]', params: { id: item.p.id } } : { pathname: '/agendamento-loja/[id]', params: { id: item.a.id } });
  return (
    <Pressable
      onPress={abrir}
      accessibilityRole="button"
      accessibilityLabel={`${pet.nome}, ${new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, ${selo.texto}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.azulClaro, borderLeftWidth: 4, borderLeftColor: cores.azul, borderRadius: 0, padding: 8, opacity: pressed ? 0.7 : 1 })}>
      <Avatar foto={pet.foto} nome={pet.nome} tamanho={34} icone="paw" />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto }} numberOfLines={1}>
          {new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {pet.nome}
        </Text>
        <Text style={{ fontSize: 12, color: cores.textoSuave }} numberOfLines={1}>
          {servicos.join(' + ')} · {item.tipo === 'pedido' ? 'motorista' : 'tutor traz'}
        </Text>
      </View>
      <Selo texto={selo.texto} cor={selo.cor} fundo={selo.fundo} />
    </Pressable>
  );
}
