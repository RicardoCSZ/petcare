import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Botao, Carregando, Cartao, Subtitulo, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchTodosPrestadores } from '@/lib/api';
import { brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { linhasRelatorio, numerosDoMes, relatorioCsv, repassesPendentes, watchTodosPagamentos, watchTodosPedidos, type Mes } from '@/lib/painel';
import { watchTodosPacotes } from '@/lib/pacotes';
import { escaparHtml, imprimirHtml } from '@/lib/print';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function deslocar(m: Mes, n: number): Mes {
  const d = new Date(m.ano, m.mes + n, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() };
}

/** Admin: números do mês (pedidos, dinheiro, prestadores) e relatório para o contador. */
export default function AdminPainel() {
  const { isAdmin, loading } = useAuth();
  const pedidos = useWatch(watchTodosPedidos, isAdmin ? [] : null);
  const pagamentos = useWatch(watchTodosPagamentos, isAdmin ? [] : null);
  const prestadores = useWatch(watchTodosPrestadores, isAdmin ? [] : null);
  const pacotes = useWatch(watchTodosPacotes, isAdmin ? [] : null);
  const hoje = new Date();
  const [mes, setMes] = useState<Mes>({ ano: hoje.getFullYear(), mes: hoje.getMonth() });

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!pedidos || !pagamentos || !prestadores || !pacotes) return <Carregando />;

  const n = numerosDoMes(mes, pedidos, pagamentos, pacotes);
  const pend = repassesPendentes(pedidos, pagamentos);
  const titulo = `${MESES[mes.mes]} de ${mes.ano}`;
  const futuro = mes.ano > hoje.getFullYear() || (mes.ano === hoje.getFullYear() && mes.mes >= hoje.getMonth());
  const semResposta = prestadores
    .filter((p) => (p.semResposta ?? 0) > 0)
    .sort((a, b) => (b.semResposta ?? 0) - (a.semResposta ?? 0))
    .slice(0, 5);
  const ativos = new Set(pedidos.filter((p) => p.status === 'concluido').map((p) => p.prestadorId)).size;

  async function copiarCsv() {
    await Clipboard.setStringAsync(relatorioCsv(n.pagamentos, n.pacotes));
    notify('Relatório copiado', 'Cole numa planilha (Excel ou Google Planilhas) ou num e-mail para o contador.');
  }

  async function imprimir() {
    const { cab, linhas } = linhasRelatorio(n.pagamentos, n.pacotes);
    const html = `<html><head><meta charset="utf-8"><style>
      body{font-family:sans-serif;font-size:11px} table{border-collapse:collapse;width:100%} th,td{border:1px solid #ccc;padding:4px;text-align:left}
      th{background:#f3ece4}</style></head><body>
      <h2>Petrilha · relatório de ${escaparHtml(titulo)}</h2>
      <p>Movimentado: ${brl(n.movimentado)} · Receita Petrilha: ${brl(n.receita)} (taxas ${brl(n.taxasTutor)} + comissões ${brl(n.comissoes)}) · Devolvido: ${brl(n.estornado)} · Gorjetas repassadas: ${brl(n.gorjetas)}</p>
      <table><tr>${cab.map((c) => `<th>${escaparHtml(c)}</th>`).join('')}</tr>
      ${linhas.map((l) => `<tr>${l.map((c) => `<td>${escaparHtml(c)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
    if (!(await imprimirHtml(html))) notify('Impressão indisponível', 'Use "Copiar planilha" e cole no computador.');
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => setMes(deslocar(mes, -1))} hitSlop={12} accessibilityLabel="Mês anterior">
          <Ionicons name="chevron-back" size={24} color={cores.primaria} />
        </Pressable>
        <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto, textTransform: 'capitalize' }}>{titulo}</Text>
        <Pressable onPress={() => !futuro && setMes(deslocar(mes, 1))} hitSlop={12} accessibilityLabel="Próximo mês" disabled={futuro}>
          <Ionicons name="chevron-forward" size={24} color={futuro ? cores.borda : cores.primaria} />
        </Pressable>
      </View>

      <Subtitulo>Dinheiro</Subtitulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Bloco rotulo="Receita Petrilha" valor={brl(n.receita)} tom={cores.sucesso} />
        <Bloco rotulo="Movimentado (Pix)" valor={brl(n.movimentado)} />
        <Bloco rotulo="Taxas dos tutores" valor={brl(n.taxasTutor)} />
        <Bloco rotulo="Comissões" valor={brl(n.comissoes)} />
        <Bloco rotulo="Repasses pendentes" valor={`${brl(pend.valor)} (${pend.quantidade})`} tom={pend.quantidade ? cores.aviso : undefined} />
        <Bloco rotulo="Devolvido" valor={brl(n.estornado)} />
        <Bloco rotulo="Pacotes vendidos" valor={String(n.pacotesVendidos)} />
      </View>

      <Subtitulo>Pedidos</Subtitulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Bloco rotulo="Recebidos" valor={String(n.recebidos)} />
        <Bloco rotulo="Concluídos" valor={String(n.concluidos)} tom={cores.sucesso} />
        <Bloco rotulo="Cancelados" valor={String(n.cancelados)} />
        <Bloco rotulo="Recusados" valor={String(n.recusados)} />
        <Bloco rotulo="Sem resposta" valor={String(n.semResposta)} tom={n.semResposta ? cores.perigo : undefined} />
        <Bloco rotulo="Conclusão" valor={n.recebidos ? `${Math.round((n.concluidos / n.recebidos) * 100)}%` : '—'} />
      </View>

      <Subtitulo>Prestadores</Subtitulo>
      <Cartao style={{ gap: 6 }}>
        <Texto>
          {prestadores.length} cadastrados · {prestadores.filter((p) => p.verificado).length} verificados · {ativos} já concluíram serviço
        </Texto>
        {semResposta.length > 0 && (
          <>
            <Texto negrito tamanho={14}>
              Mais pedidos sem resposta
            </Texto>
            {semResposta.map((p) => (
              <Texto key={p.id} suave tamanho={13}>
                {p.nome}: {p.semResposta}
              </Texto>
            ))}
          </>
        )}
      </Cartao>

      <Subtitulo>Relatório para o contador</Subtitulo>
      <Texto suave tamanho={13}>
        {n.pagamentos.length} pagamento(s) e {n.pacotesVendidos} pacote(s) confirmados em {titulo}, com taxa, comissão, repasse e devoluções.
      </Texto>
      <Botao titulo="Copiar planilha (CSV)" variante="secundario" icone={<Ionicons name="copy-outline" size={18} color={cores.primaria} />} onPress={copiarCsv} />
      <Botao titulo="Imprimir / salvar PDF" variante="claro" icone={<Ionicons name="print-outline" size={18} color={cores.texto} />} onPress={imprimir} />
    </Tela>
  );
}

function Bloco({ rotulo, valor, tom }: { rotulo: string; valor: string; tom?: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12, gap: 2 }}>
      <Text style={{ color: cores.textoSuave, fontSize: 12 }}>{rotulo}</Text>
      <Text style={{ color: tom ?? cores.texto, fontSize: 18, fontWeight: '800' }}>{valor}</Text>
    </View>
  );
}
