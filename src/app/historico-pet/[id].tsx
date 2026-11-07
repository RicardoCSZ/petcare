import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { tituloPedido } from '@/components/cartao-pedido';
import { Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { FotoPet, visualServico } from '@/components/visual';
import { watchPedidosTutor, watchPet } from '@/lib/api';
import { tipoRegistro, type TipoRegistro } from '@/lib/diario';
import { carregarHistorico, porDia, resumo, type EntradaHistorico, type TipoEntrada } from '@/lib/historico';
import { useWatch } from '@/lib/hooks';

const PERIODOS = [
  { dias: 7, rotulo: '7 dias' },
  { dias: 30, rotulo: '30 dias' },
  { dias: 0, rotulo: 'Tudo' },
] as const;

const FILTROS: { chave: string; rotulo: string; tipos: TipoEntrada[] | null }[] = [
  { chave: 'tudo', rotulo: 'Tudo', tipos: null },
  { chave: 'rotina', rotulo: 'Rotina', tipos: ['tarefa'] },
  { chave: 'remedio', rotulo: 'Remédios', tipos: ['remedio'] },
  { chave: 'ocorrencia', rotulo: 'Ocorrências', tipos: ['ocorrencia'] },
  { chave: 'comida', rotulo: 'Comida e água', tipos: ['alimentacao', 'agua'] },
  { chave: 'outros', rotulo: 'Humor e outros', tipos: ['necessidades', 'brincadeira', 'humor', 'observacao'] },
  { chave: 'servico', rotulo: 'Serviços', tipos: ['servico'] },
];

const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const primeiro = (nome: string) => nome.split(' ')[0];

/** Histórico do pet: diário de todos os cuidadores e os serviços concluídos (tutor e co-tutores). */
export default function HistoricoPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pet = useWatch(watchPet, [id]);
  const pedidos = useWatch(watchPedidosTutor, pet ? [pet.donoId] : null);
  const [historico, setHistorico] = useState<{ chave: string; entradas: EntradaHistorico[] } | null>(null);
  const [periodo, setPeriodo] = useState<number>(30);
  const [filtro, setFiltro] = useState('tudo');
  // Início do período contado de quando a tela abriu.
  const [abertoEm] = useState(() => Date.now());

  // Recarrega quando um pedido do pet muda de status (ex.: hospedagem terminou).
  const chave = pedidos ? pedidos.map((p) => `${p.id}:${p.status}`).join(',') : null;
  useEffect(() => {
    if (!chave || !pedidos) return;
    let cancelado = false;
    carregarHistorico(id, pedidos).then((entradas) => !cancelado && setHistorico({ chave, entradas }));
    return () => {
      cancelado = true;
    };
    // `chave` resume `pedidos`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, id]);

  if (pet === undefined || !historico) return <Carregando />;
  if (!pet) return <Tela><Texto>Pet não encontrado.</Texto></Tela>;

  const desde = periodo ? abertoEm - periodo * 86_400_000 : 0;
  const doPeriodo = historico.entradas.filter((e) => e.em.getTime() >= desde);
  const tipos = FILTROS.find((f) => f.chave === filtro)?.tipos;
  const visiveis = tipos ? doPeriodo.filter((e) => tipos.includes(e.tipo)) : doPeriodo;
  const r = resumo(doPeriodo);

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <FotoPet foto={pet.foto} especie={pet.especie} tamanho={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
          <Texto suave tamanho={13}>
            Tudo o que os cuidadores registraram, de todos os serviços.
          </Texto>
        </View>
      </View>

      <Pressable
        onPress={() => router.push({ pathname: '/relatorio-pet/[id]', params: { id: pet.id } })}
        accessibilityRole="link"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.primariaClara, borderRadius: raio.g, padding: 12 }}>
        <Ionicons name="document-text-outline" size={22} color={cores.primaria} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: cores.primaria }}>Relatório do mês</Text>
          <Text style={{ fontSize: 12, color: cores.textoSuave }}>Resumo e PDF para a família e o veterinário</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={cores.primaria} />
      </Pressable>

      <Pilulas opcoes={PERIODOS.map((p) => ({ chave: String(p.dias), rotulo: p.rotulo }))} valor={String(periodo)} onChange={(v) => setPeriodo(Number(v))} />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Numero valor={String(r.servicos)} rotulo={r.servicos === 1 ? 'serviço' : 'serviços'} />
        <Numero valor={r.rotina == null ? '—' : `${r.rotina}%`} rotulo="da rotina feita" cor={r.rotina != null && r.rotina < 80 ? cores.aviso : cores.sucesso} />
        <Numero valor={String(r.remedios)} rotulo={r.remedios === 1 ? 'remédio' : 'remédios'} cor={cores.roxo} />
        <Numero valor={String(r.ocorrencias)} rotulo={r.ocorrencias === 1 ? 'ocorrência' : 'ocorrências'} cor={r.ocorrencias ? cores.perigo : cores.texto} />
      </View>

      <Pilulas opcoes={FILTROS.map((f) => ({ chave: f.chave, rotulo: f.rotulo }))} valor={filtro} onChange={setFiltro} rolavel />

      {visiveis.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 32 }}>
          <Ionicons name="document-text-outline" size={40} color={cores.textoSuave} />
          <Texto suave centro>
            {historico.entradas.length === 0
              ? `Nada registrado ainda. O diário das hospedagens de ${pet.nome} aparece aqui.`
              : 'Nada neste período ou filtro.'}
          </Texto>
        </View>
      ) : (
        porDia(visiveis).map((g) => (
          <View key={g.dia} style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: cores.textoSuave, textTransform: 'uppercase' }}>{g.dia}</Text>
            <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda }}>
              {g.entradas.map((e, i) => (
                <Linha key={e.id} e={e} primeira={i === 0} />
              ))}
            </View>
          </View>
        ))
      )}
    </Tela>
  );
}

function Linha({ e, primeira }: { e: EntradaHistorico; primeira: boolean }) {
  const servico = e.tipo === 'servico';
  const visual = servico ? visualServico[e.pedido.tipo] : null;
  const t = servico ? null : tipoRegistro(e.tipo as TipoRegistro);
  const naoFeito = e.status === 'nao_feito';
  const cor = naoFeito ? cores.perigo : (visual?.cor ?? t!.cor);
  const icone = servico ? visual!.icone : e.tipo === 'tarefa' ? (naoFeito ? 'close-circle' : 'checkmark-circle') : t!.icone;
  const titulo = servico ? tituloPedido(e.pedido) : e.tipo === 'tarefa' ? `${e.titulo}${naoFeito ? ' · não feito' : ''}` : t!.rotulo;
  return (
    <Pressable
      onPress={() => router.push(servico ? `/pedido/${e.pedido.id}` : `/diario/${e.pedido.id}`)}
      style={{ flexDirection: 'row', gap: 12, padding: 12, borderTopWidth: primeira ? 0 : 1, borderTopColor: cores.borda }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: cor + '1A', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cor} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '700', color: naoFeito ? cores.perigo : cores.texto }}>{titulo}</Text>
        {e.nota ? <Text style={{ color: cores.texto, lineHeight: 19 }}>{e.nota}</Text> : null}
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>
          {hora(e.em)} · {servico ? `concluído com ${primeiro(e.pedido.prestadorNome)}` : primeiro(e.pedido.prestadorNome)}
        </Text>
      </View>
    </Pressable>
  );
}

function Numero({ valor, rotulo, cor = cores.texto }: { valor: string; rotulo: string; cor?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: raio.m, borderWidth: 1, borderColor: cores.borda, padding: 10, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: cor }}>{valor}</Text>
      <Text style={{ fontSize: 11, color: cores.textoSuave, textAlign: 'center' }}>{rotulo}</Text>
    </View>
  );
}

function Pilulas({ opcoes, valor, onChange, rolavel }: { opcoes: { chave: string; rotulo: string }[]; valor: string; onChange: (v: string) => void; rolavel?: boolean }) {
  const itens = opcoes.map((o) => {
    const ativo = o.chave === valor;
    return (
      <Pressable
        key={o.chave}
        onPress={() => onChange(o.chave)}
        accessibilityRole="button"
        accessibilityState={{ selected: ativo }}
        style={{
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: 999,
          borderWidth: 1.5,
          borderColor: ativo ? cores.primaria : cores.borda,
          backgroundColor: ativo ? cores.primariaClara : '#fff',
        }}>
        <Text style={{ fontWeight: '700', color: ativo ? cores.primaria : cores.texto }}>{o.rotulo}</Text>
      </Pressable>
    );
  });
  return rolavel ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {itens}
    </ScrollView>
  ) : (
    <View style={{ flexDirection: 'row', gap: 8 }}>{itens}</View>
  );
}
