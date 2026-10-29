import { mudarStatus } from './api';
import { notificar } from './notificacoes';
import type { Pedido, StatusPedido } from './types';

/**
 * Passeio recorrente ("todo seg, qua e sex às 18h por 4 semanas"): um pedido por data, todos com o
 * mesmo `serieId`. Cada um segue o fluxo normal (aceite, check-in, expiração, avaliação); aqui ficam
 * só a geração das datas e as ações em lote, com um aviso resumido em vez de um por passeio.
 */

export const DIAS_SEMANA: { valor: number; rotulo: string }[] = [
  { valor: 1, rotulo: 'Seg' },
  { valor: 2, rotulo: 'Ter' },
  { valor: 3, rotulo: 'Qua' },
  { valor: 4, rotulo: 'Qui' },
  { valor: 5, rotulo: 'Sex' },
  { valor: 6, rotulo: 'Sáb' },
  { valor: 0, rotulo: 'Dom' },
];

export const SEMANAS_MAX = 8;
export const SEMANAS_PADRAO = 4;

/** Datas da série: a partir de `inicio` (incluída), nos dias da semana escolhidos, no mesmo horário. */
export function datasDaSerie(inicio: Date, dias: number[], semanas: number): Date[] {
  const datas: Date[] = [];
  const dia = new Date(inicio);
  for (let i = 0; i < semanas * 7; i++) {
    if (i === 0 || dias.includes(dia.getDay())) datas.push(new Date(dia));
    dia.setDate(dia.getDate() + 1);
  }
  return datas;
}

const dd = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const hh = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "12 passeios · seg, qua e sex às 18:00 · de 13/10 a 07/11" */
export function resumoSerie(datas: Date[]) {
  if (!datas.length) return '';
  const nomes = DIAS_SEMANA.filter((d) => datas.some((x) => x.getDay() === d.valor)).map((d) => d.rotulo.toLowerCase());
  const dias = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
  return `${datas.length} passeio${datas.length > 1 ? 's' : ''} · ${dias} às ${hh(datas[0])} · de ${dd(datas[0])} a ${dd(datas[datas.length - 1])}`;
}

export const novoSerieId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Pedidos da mesma série, em ordem de data. */
export const daSerie = (lista: Pedido[], serieId: string) =>
  lista.filter((p) => p.serieId === serieId).sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis());

const primeiro = (nome: string) => nome.split(' ')[0];

/**
 * Mesma transição em vários pedidos da série (cada um no seu batch: as regras e as estatísticas
 * são por pedido). Devolve quantos deram certo; um aviso só, no fim.
 */
async function emLote(pedidos: Pedido[], para: StatusPedido, aviso: (n: number, p: Pedido) => { para: string; titulo: string; corpo: string }) {
  let ok = 0;
  for (const p of pedidos) {
    try {
      await mudarStatus(p, para, undefined, { avisar: false });
      ok++;
    } catch {
      // segue com os outros (ex.: um deles expirou no meio do caminho)
    }
  }
  if (ok && pedidos[0]) {
    const a = aviso(ok, pedidos[0]);
    const tipo = para === 'aceito' ? 'status' : 'cancelado';
    void notificar(a.para, tipo, { titulo: a.titulo, corpo: a.corpo, url: `/pedido/${pedidos[0].id}` }, { pedidoId: pedidos[0].id });
  }
  return ok;
}

export const aceitarSerie = (pendentes: Pedido[]) =>
  emLote(pendentes, 'aceito', (n, p) => ({
    para: p.tutorId,
    titulo: 'Passeios aceitos 🐾',
    corpo: `${primeiro(p.prestadorNome)} aceitou ${n} passeio${n > 1 ? 's' : ''} com ${p.pet.nome}.`,
  }));

export const recusarSerie = (pendentes: Pedido[]) =>
  emLote(pendentes, 'recusado', (n, p) => ({
    para: p.tutorId,
    titulo: 'Passeios recusados',
    corpo: `${primeiro(p.prestadorNome)} não pode atender ${n} passeio${n > 1 ? 's' : ''} com ${p.pet.nome}. Escolha outro prestador.`,
  }));

/** Tutor cancela os que ainda não começaram (aguardando ou aceitos). */
export const cancelarSerie = (futuros: Pedido[]) =>
  emLote(futuros, 'cancelado', (n, p) => ({
    para: p.prestadorId,
    titulo: 'Passeios cancelados',
    corpo: `${primeiro(p.tutorNome)} cancelou ${n} passeio${n > 1 ? 's' : ''} com ${p.pet.nome}.`,
  }));
