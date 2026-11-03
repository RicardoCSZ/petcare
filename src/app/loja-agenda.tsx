import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Abas, Avatar, Botao, Carregando, Selo, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { mudarStatus, watchPedidosLoja } from '@/lib/api';
import { brl, hora, servicoPetShopLabel, servicosDoPedido, statusFinais, statusLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { formatarPlaca } from '@/lib/verificacao';
import type { Pedido, StatusPedido } from '@/lib/types';

type Aba = 'proximos' | 'historico';

const PORTE = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' } as const;
const ESPECIE = { cachorro: 'Cachorro', gato: 'Gato', outro: 'Pet' } as const;

/** Etapas em que a loja age (espelho de ehLoja/transicaoOk em firestore.rules). */
const ACAO_LOJA: Partial<Record<StatusPedido, { para: StatusPedido; titulo: string; icone: keyof typeof Ionicons.glyphMap }>> = {
  no_petshop: { para: 'servico_iniciado', titulo: 'Iniciar serviço', icone: 'play' },
  servico_iniciado: { para: 'pronto_retorno', titulo: 'Pet pronto para buscar', icone: 'checkmark-done' },
};

/** Visual do status do ponto de vista da loja. */
function seloLoja(p: Pedido): { texto: string; cor: string; fundo: string } {
  switch (p.status) {
    case 'aguardando':
      return { texto: 'Aguardando motorista', cor: cores.aviso, fundo: cores.avisoClaro };
    case 'aceito':
      return { texto: 'Confirmado', cor: cores.primaria, fundo: cores.primariaClara };
    case 'a_caminho':
      return { texto: 'Motorista buscando o pet', cor: cores.azul, fundo: cores.azulClaro };
    case 'no_petshop':
      return { texto: 'Pet chegou na loja', cor: cores.azul, fundo: cores.azulClaro };
    case 'servico_iniciado':
      return { texto: 'Em atendimento', cor: cores.azul, fundo: cores.azulClaro };
    case 'pronto_retorno':
      return { texto: 'Aguardando retirada', cor: cores.aviso, fundo: cores.avisoClaro };
    case 'retornando':
      return { texto: 'Voltando para casa', cor: cores.primaria, fundo: cores.primariaClara };
    case 'concluido':
      return { texto: 'Concluído', cor: cores.sucesso, fundo: cores.primariaClara };
    default:
      return { texto: statusLabel(p.status, p.tipo), cor: cores.perigo, fundo: cores.perigoClaro };
  }
}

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
  const [aba, setAba] = useState<Aba>('proximos');
  const [hoje] = useState(() => inicioDoDia(Date.now()));

  if (loading) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop') return <Redirect href="/" />;
  if (!pedidos) return <Carregando />;

  const ativos = pedidos.filter((p) => !statusFinais.includes(p.status));
  const historico = pedidos.filter((p) => statusFinais.includes(p.status)).reverse();
  const lista = aba === 'proximos' ? ativos : historico;
  const naLoja = ativos.filter((p) => p.status === 'no_petshop' || p.status === 'servico_iniciado' || p.status === 'pronto_retorno').length;
  const deHoje = ativos.filter((p) => inicioDoDia(p.agendadoPara.toMillis()) === hoje).length;

  // Agrupa por dia, na ordem da lista.
  const grupos: { dia: string; itens: Pedido[] }[] = [];
  for (const p of lista) {
    const dia = rotuloDia(p.agendadoPara.toMillis(), hoje);
    const ult = grupos[grupos.length - 1];
    if (ult?.dia === dia) ult.itens.push(p);
    else grupos.push({ dia, itens: [p] });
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
          { valor: 'historico', rotulo: 'Histórico' },
        ]}
        valor={aba}
        onChange={setAba}
      />
      {grupos.length === 0 && (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 32 }}>
          <Ionicons name={aba === 'proximos' ? 'calendar-outline' : 'time-outline'} size={40} color={cores.textoSuave} />
          <Texto suave centro>
            {aba === 'proximos'
              ? 'Nenhum pet agendado. Quando um tutor pedir transporte para sua loja, o agendamento aparece aqui.'
              : 'Os atendimentos encerrados aparecem aqui.'}
          </Texto>
        </View>
      )}
      {grupos.map((g) => (
        <View key={g.dia} style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase', letterSpacing: 0.5 }}>{g.dia}</Text>
          {g.itens.map((p) => (
            <CartaoAgendamento key={p.id} pedido={p} />
          ))}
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

function CartaoAgendamento({ pedido: p }: { pedido: Pedido }) {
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
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden', opacity: encerrado ? 0.75 : 1 }}>
      <View style={{ flexDirection: 'row', gap: 12, padding: 14 }}>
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
      </View>

      <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {servicosDoPedido(p).map((s) => (
            <View key={s} style={{ backgroundColor: cores.fundo, borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: cores.texto }}>
                {servicoPetShopLabel[s].emoji} {servicoPetShopLabel[s].titulo}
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
