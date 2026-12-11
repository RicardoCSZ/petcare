import { collection, onSnapshot } from 'firebase/firestore';

import { db } from './firebase';
import type { Pacote } from './pacotes';
import type { Pagamento } from './pagamentos';
import type { Pedido } from './types';

/**
 * Painel do admin: números do mês a partir de todos os pedidos e pagamentos (só admins listam,
 * pelas regras). Valores em centavos.
 */

export function watchTodosPedidos(cb: (lista: Pedido[]) => void) {
  return onSnapshot(
    collection(db, 'pedidos'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Pedido)),
    () => cb([]),
  );
}

export function watchTodosPagamentos(cb: (lista: (Pagamento & { id: string })[]) => void) {
  return onSnapshot(
    collection(db, 'pagamentos'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Pagamento) }))),
    () => cb([]),
  );
}

export interface Mes {
  ano: number;
  mes: number; // 0-11
}

const noMes = (t: { toDate: () => Date } | undefined, m: Mes) => {
  if (!t) return false;
  const d = t.toDate();
  return d.getFullYear() === m.ano && d.getMonth() === m.mes;
};

export function numerosDoMes(m: Mes, pedidos: Pedido[], pagamentos: (Pagamento & { id: string })[], pacotes: Pacote[] = []) {
  const recebidos = pedidos.filter((p) => noMes(p.tempos.aguardando ?? p.agendadoPara, m));
  const concluidos = pedidos.filter((p) => p.status === 'concluido' && noMes(p.tempos.concluido, m));
  const pagosMes = pagamentos.filter((p) => (p.status === 'pago' || p.status === 'estornado') && noMes(p.confirmadoEm, m));
  // Passeio pago com crédito de pacote: o dinheiro entrou na compra do pacote (contada abaixo), não aqui.
  const validos = pagosMes.filter((p) => p.status === 'pago' && !p.pacoteId);
  const pacotesMes = pacotes.filter((p) => p.status === 'pago' && noMes(p.confirmadoEm, m));
  const soma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  return {
    recebidos: recebidos.length,
    concluidos: concluidos.length,
    cancelados: recebidos.filter((p) => p.status === 'cancelado').length,
    semResposta: recebidos.filter((p) => p.status === 'expirado').length,
    recusados: recebidos.filter((p) => p.status === 'recusado').length,
    /** Total pago pelos tutores (sem estornos). */
    movimentado: soma(validos.map((p) => p.totalTutor)) + soma(pacotesMes.map((p) => p.totalTutor)),
    /** Receita do Petrilha: taxa do tutor + comissão do prestador (avulsos + pacotes). */
    receita: soma(validos.map((p) => p.totalTutor - p.repasse)) + soma(pacotesMes.map((p) => p.totalTutor - p.repasse)),
    taxasTutor: soma(validos.map((p) => p.taxaTutor)) + soma(pacotesMes.map((p) => p.taxaTutor)),
    comissoes: soma(validos.map((p) => p.comissao)) + soma(pacotesMes.map((p) => p.comissao)),
    pacotesVendidos: pacotesMes.length,
    pacotes: pacotesMes,
    estornado: soma(pagosMes.filter((p) => p.status === 'estornado').map((p) => p.totalTutor)),
    gorjetas: soma(pagamentos.filter((p) => p.gorjetaRepassadaEm && noMes(p.gorjetaRepassadaEm, m)).map((p) => p.gorjeta ?? 0)),
    pagamentos: pagosMes,
  };
}

/** Repasses que ainda faltam (pago, serviço concluído, sem repasse). */
export function repassesPendentes(pedidos: Pedido[], pagamentos: (Pagamento & { id: string })[]) {
  const concluido = new Set(pedidos.filter((p) => p.status === 'concluido').map((p) => p.id));
  const lista = pagamentos.filter((p) => p.status === 'pago' && !p.repassadoEm && concluido.has(p.id));
  return { quantidade: lista.length, valor: lista.reduce((s, p) => s + p.repasse, 0) };
}

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const data = (t?: { toDate: () => Date }) => (t ? t.toDate().toLocaleDateString('pt-BR') : '');
const csvCampo = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Linhas do relatório para o contador (separador ";" e vírgula decimal, como o Excel em português abre). */
export function linhasRelatorio(pagamentos: (Pagamento & { id: string })[], pacotes: Pacote[] = []) {
  const cab = ['Data', 'Pedido', 'Identificador Pix', 'Tutor', 'Prestador', 'Total pago', 'Taxa tutor', 'Comissão prestador', 'Repasse', 'Receita Petrilha', 'Situação', 'Repassado em', 'Gorjeta'];
  const linhas = pagamentos
    .slice()
    .sort((a, b) => (a.confirmadoEm?.toMillis() ?? 0) - (b.confirmadoEm?.toMillis() ?? 0))
    .map((p) => [
      data(p.confirmadoEm),
      p.id,
      p.txid ?? '',
      p.tutorNome ?? '',
      p.prestadorNome ?? '',
      reais(p.totalTutor),
      reais(p.taxaTutor),
      reais(p.comissao),
      reais(p.repasse),
      reais(p.status === 'estornado' || p.pacoteId ? 0 : p.totalTutor - p.repasse),
      p.status === 'estornado' ? 'Devolvido' : p.pacoteId ? 'Pago com pacote' : 'Pago',
      data(p.repassadoEm),
      p.gorjeta && p.gorjetaRepassadaEm ? reais(p.gorjeta) : '',
    ]);
  const linhasPacotes = pacotes.map((k) => [
    data(k.confirmadoEm),
    `pacote ${k.id}`,
    k.txid,
    k.tutorNome,
    k.prestadorNome,
    reais(k.totalTutor),
    reais(k.taxaTutor),
    reais(k.comissao),
    '', // repassado por passeio feito (linhas "Pago com pacote")
    reais(k.totalTutor - k.repasse),
    `Pacote de ${k.quantidade} passeios`,
    '',
    '',
  ]);
  return { cab, linhas: [...linhas, ...linhasPacotes] };
}

export function relatorioCsv(pagamentos: (Pagamento & { id: string })[], pacotes: Pacote[] = []) {
  const { cab, linhas } = linhasRelatorio(pagamentos, pacotes);
  return [cab, ...linhas].map((l) => l.map(csvCampo).join(';')).join('\n');
}
