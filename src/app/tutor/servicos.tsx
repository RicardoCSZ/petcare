import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CartaoLevado } from '@/components/cartao-levado';
import { CartaoPedido } from '@/components/cartao-pedido';
import { Botao, Carregando, Tela, cores, raio, type NomeIcone } from '@/components/ui';
import { visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { agendamentoAtivo, watchAgendamentosTutor } from '@/lib/agendamentos';
import { watchPedidosTutor } from '@/lib/api';
import { ativo, brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import type { Pedido, TipoServico } from '@/lib/types';

type Aba = 'andamento' | 'historico';
type Filtro = 'todos' | TipoServico;

const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'passeio', rotulo: 'Passeio' },
  { valor: 'transporte', rotulo: 'Pet Shop' },
  { valor: 'petsitter', rotulo: 'Hospedagem' },
];

const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const nomeMes = (d: Date) => {
  const t = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Agrupa mantendo a ordem: [{ titulo, itens }]. */
function agrupar(lista: Pedido[], chave: (p: Pedido) => string) {
  const grupos: { titulo: string; itens: Pedido[] }[] = [];
  for (const p of lista) {
    const k = chave(p);
    const g = grupos.find((x) => x.titulo === k);
    if (g) g.itens.push(p);
    else grupos.push({ titulo: k, itens: [p] });
  }
  return grupos;
}

/** Tela 13 — Meus serviços (em andamento / histórico). */
export default function ServicosTutor() {
  const { user } = useAuth();
  const pedidos = useWatch(watchPedidosTutor, user ? [user.uid] : null);
  // Pet shop em que o próprio tutor leva o pet (sem motorista).
  const levados = useWatch(watchAgendamentosTutor, user ? [user.uid] : null) ?? [];
  const [aba, setAba] = useState<Aba>('andamento');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  if (!pedidos) return <Carregando />;

  const andamento = pedidos.filter((p) => ativo(p.status));
  const levadosDaAba = (aba === 'andamento' ? levados.filter(agendamentoAtivo) : levados.filter((a) => !agendamentoAtivo(a)).reverse()).filter(
    () => filtro === 'todos' || filtro === 'transporte',
  );
  const historico = pedidos.filter((p) => !ativo(p.status));
  const paraAvaliar = historico.filter((p) => p.status === 'concluido' && !p.avaliado).length;
  const gasto = historico.filter((p) => p.status === 'concluido').reduce((s, p) => s + p.valor, 0);

  const base = (aba === 'andamento' ? andamento : historico).filter((p) => filtro === 'todos' || p.tipo === filtro);
  const hoje = new Date();
  const grupos =
    aba === 'andamento'
      ? agrupar(
          // Mais próximos primeiro.
          [...base].sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis()),
          (p) => (p.status === 'aguardando' ? 'Aguardando resposta' : mesmoDia(p.agendadoPara.toDate(), hoje) ? 'Hoje' : 'Próximos'),
        ).sort((a, b) => ORDEM.indexOf(a.titulo) - ORDEM.indexOf(b.titulo))
      : agrupar(base, (p) => nomeMes(p.agendadoPara.toDate()));

  return (
    <Tela>
      {/* Resumo */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Numero icone="time" cor={cores.azul} fundo={cores.azulClaro} valor={String(andamento.length)} rotulo="Em andamento" />
        <Numero icone="star" cor={cores.estrela} fundo={cores.avisoClaro} valor={String(paraAvaliar)} rotulo="Para avaliar" />
        <Numero icone="wallet" cor={cores.primaria} fundo={cores.primariaClara} valor={brl(gasto)} rotulo="Investido" />
      </View>

      {/* Abas com contador */}
      <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 999, borderWidth: 1, borderColor: cores.borda, padding: 4 }}>
        {(
          [
            { valor: 'andamento', rotulo: 'Em andamento', n: andamento.length },
            { valor: 'historico', rotulo: 'Histórico', n: historico.length },
          ] as const
        ).map((a) => {
          const sel = aba === a.valor;
          return (
            <Pressable
              key={a.valor}
              onPress={() => setAba(a.valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: sel }}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 999, backgroundColor: sel ? cores.primaria : 'transparent' }}>
              <Text style={{ fontWeight: '800', color: sel ? '#fff' : cores.texto }}>{a.rotulo}</Text>
              <View style={{ minWidth: 22, paddingHorizontal: 6, borderRadius: 999, backgroundColor: sel ? 'rgba(255,255,255,0.25)' : cores.fundo }}>
                <Text style={{ fontSize: 12, fontWeight: '800', textAlign: 'center', color: sel ? '#fff' : cores.textoSuave }}>{a.n}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Filtro por serviço */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTROS.map((f) => {
          const sel = filtro === f.valor;
          const cor = f.valor === 'todos' ? cores.primaria : visualServico[f.valor].cor;
          return (
            <Pressable
              key={f.valor}
              onPress={() => setFiltro(f.valor)}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: sel ? cor : cores.borda,
                backgroundColor: sel ? cor : '#fff',
              }}>
              {f.valor !== 'todos' && <Ionicons name={visualServico[f.valor].icone} size={14} color={sel ? '#fff' : cor} />}
              <Text style={{ fontWeight: '700', color: sel ? '#fff' : cores.texto }}>{f.rotulo}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {levadosDaAba.length > 0 && (
        <Grupo titulo="Pet shop · você leva" n={levadosDaAba.length}>
          {levadosDaAba.map((a) => (
            <CartaoLevado key={a.id} agendamento={a} />
          ))}
        </Grupo>
      )}

      {grupos.length === 0 && levadosDaAba.length === 0 ? (
        <Vazio aba={aba} filtrado={filtro !== 'todos'} />
      ) : (
        grupos.map((g) => (
          <Grupo key={g.titulo} titulo={g.titulo} n={g.itens.length}>
            {g.itens.map((p) => (
              <CartaoPedido key={p.id} pedido={p} visao="tutor" />
            ))}
          </Grupo>
        ))
      )}
    </Tela>
  );
}

const ORDEM = ['Hoje', 'Próximos', 'Aguardando resposta'];

function Grupo({ titulo, n, children }: { titulo: string; n: number; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: cores.primaria, textTransform: 'uppercase' }}>{titulo}</Text>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>{n}</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
      </View>
      {children}
    </View>
  );
}

function Numero({ icone, cor, fundo, valor, rotulo }: { icone: NomeIcone; cor: string; fundo: string; valor: string; rotulo: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12, gap: 6 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={16} color={cor} />
      </View>
      <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text style={{ fontSize: 11, color: cores.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

function Vazio({ aba, filtrado }: { aba: Aba; filtrado: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 12 }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={aba === 'andamento' ? 'paw' : 'time'} size={38} color={cores.primaria} />
      </View>
      <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto, textAlign: 'center' }}>
        {filtrado ? 'Nada com esse filtro' : aba === 'andamento' ? 'Nenhum serviço em andamento' : 'Seu histórico está vazio'}
      </Text>
      <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>
        {aba === 'andamento' ? 'Peça um passeio, transporte ou hospedagem e acompanhe tudo por aqui.' : 'Os serviços concluídos e cancelados aparecem aqui.'}
      </Text>
      {aba === 'andamento' && !filtrado && <Botao titulo="Pedir um serviço" onPress={() => router.push('/tutor')} />}
    </View>
  );
}
