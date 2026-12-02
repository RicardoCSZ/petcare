import { ganhoPrestador } from './comissao';
import type { Pedido, Review, TipoServico } from './types';

/**
 * Painel de desempenho do prestador (como o do CareLink): números de um mês a partir dos próprios
 * pedidos e avaliações, que ele já lê. Pedido entra no mês em que chegou (tempos.aguardando);
 * ganhos e serviços concluídos, no mês em que foram concluídos.
 */

export interface Mes {
  ano: number;
  mes: number;
}

export interface NumerosMes extends Mes {
  recebidos: number;
  aceitos: number;
  recusados: number;
  expirados: number;
  /** Aceitos sobre os respondidos ou expirados; null sem pedidos. */
  taxaAceite: number | null;
  /** Minutos até aceitar ou recusar (média). */
  respostaMin: number | null;
  concluidos: number;
  canceladosDepois: number;
  ganhos: number;
  porTipo: Record<TipoServico, number>;
  nota: number | null;
  avaliacoes: number;
  /** Dia da semana com mais pedidos recebidos (0 = domingo). */
  diaForte: number | null;
}

const doMes = (t: { toDate: () => Date } | undefined, m: Mes) => {
  const d = t?.toDate();
  return !!d && d.getFullYear() === m.ano && d.getMonth() === m.mes;
};

/** Os últimos `n` meses, do mais antigo ao atual. */
export function ultimosMeses(agora: Date, n = 6): Mes[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(agora.getFullYear(), agora.getMonth() - (n - 1 - i), 1);
    return { ano: d.getFullYear(), mes: d.getMonth() };
  });
}

export function numerosDoMes(pedidos: Pedido[], reviews: Review[], m: Mes): NumerosMes {
  const recebidos = pedidos.filter((p) => doMes(p.tempos.aguardando, m));
  const aceitos = recebidos.filter((p) => p.tempos.aceito).length;
  const recusados = recebidos.filter((p) => p.tempos.recusado).length;
  const expirados = recebidos.filter((p) => p.status === 'expirado').length;
  const decididos = aceitos + recusados + expirados;
  const tempos = recebidos
    .map((p) => {
      const ini = p.tempos.aguardando?.toMillis();
      const fim = (p.tempos.aceito ?? p.tempos.recusado)?.toMillis();
      return ini && fim ? (fim - ini) / 60_000 : null;
    })
    .filter((t): t is number => t != null);
  const concluidos = pedidos.filter((p) => p.status === 'concluido' && doMes(p.tempos.concluido, m));
  const porTipo: Record<TipoServico, number> = { passeio: 0, transporte: 0, petsitter: 0 };
  for (const p of concluidos) porTipo[p.tipo]++;
  const notas = reviews.filter((r) => doMes(r.criadoEm, m));
  const dias = Array<number>(7).fill(0);
  for (const p of recebidos) dias[p.agendadoPara.toDate().getDay()]++;
  const max = Math.max(...dias);
  return {
    ...m,
    recebidos: recebidos.length,
    aceitos,
    recusados,
    expirados,
    taxaAceite: decididos ? Math.round((aceitos / decididos) * 100) : null,
    respostaMin: tempos.length ? Math.round(tempos.reduce((s, t) => s + t, 0) / tempos.length) : null,
    concluidos: concluidos.length,
    canceladosDepois: recebidos.filter((p) => p.status === 'cancelado' && p.tempos.aceito).length,
    // Líquido da comissão quando pago pelo app.
    ganhos: concluidos.reduce((s, p) => s + ganhoPrestador(p), 0),
    porTipo,
    nota: notas.length ? Math.round((notas.reduce((s, r) => s + r.nota, 0) / notas.length) * 10) / 10 : null,
    avaliacoes: notas.length,
    diaForte: max > 0 ? dias.indexOf(max) : null,
  };
}

/** "8 min", "2 h 10 min" */
export function textoMinutos(min: number) {
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
