import { collection, onSnapshot, query, Timestamp, where } from 'firebase/firestore';

import { db, erroListener } from './firebase';
import type { Agenda, Ocupacao } from './types';

export const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Seg a sáb, 8h às 18h — ponto de partida para quem ainda não configurou. */
export const agendaPadrao: Agenda = {
  semana: {
    '0': null,
    '1': { inicio: '08:00', fim: '18:00' },
    '2': { inicio: '08:00', fim: '18:00' },
    '3': { inicio: '08:00', fim: '18:00' },
    '4': { inicio: '08:00', fim: '18:00' },
    '5': { inicio: '08:00', fim: '18:00' },
    '6': { inicio: '08:00', fim: '14:00' },
  },
  bloqueios: [],
};

const pad = (n: number) => String(n).padStart(2, '0');
export const dataISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** "Seg a Sex, 08:00–18:00 · Sáb, 08:00–14:00" */
export function resumoAgenda(a?: Agenda | null) {
  if (!a) return 'Horários não informados';
  const grupos: { dias: number[]; faixa: string }[] = [];
  for (let d = 1; d <= 7; d++) {
    const dia = d % 7; // começa na segunda
    const f = a.semana[String(dia) as keyof Agenda['semana']];
    if (!f) continue;
    const faixa = `${f.inicio}–${f.fim}`;
    const ult = grupos[grupos.length - 1];
    const anterior = ult?.dias[ult.dias.length - 1];
    if (ult && ult.faixa === faixa && (anterior + 1) % 7 === dia) ult.dias.push(dia);
    else grupos.push({ dias: [dia], faixa });
  }
  if (!grupos.length) return 'Sem horários de atendimento';
  return grupos
    .map((g) => {
      const nomes = g.dias.length > 2 ? `${DIAS_CURTOS[g.dias[0]]} a ${DIAS_CURTOS[g.dias[g.dias.length - 1]]}` : g.dias.map((d) => DIAS_CURTOS[d]).join(' e ');
      return `${nomes}, ${g.faixa}`;
    })
    .join(' · ');
}

/** Aberto neste instante pela semana informada? Null = sem horários cadastrados. */
export function abertoAgora(semana: Agenda['semana'] | undefined, agora: Date) {
  if (!semana) return null;
  const f = semana[String(agora.getDay()) as keyof Agenda['semana']];
  if (!f) return false;
  const m = agora.getHours() * 60 + agora.getMinutes();
  return m >= minutos(f.inicio) && m < minutos(f.fim);
}

/** O pet precisa chegar com tempo para o serviço: até esta folga antes de a loja fechar. */
export const LOJA_ANTES_DE_FECHAR_MIN = 60;

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Por que o pet shop não recebe o pet neste horário (null = recebe). Sem horários cadastrados, não
 * restringe. O pet tem que chegar com a loja aberta e pelo menos LOJA_ANTES_DE_FECHAR_MIN antes de fechar.
 */
export function lojaFechadaEm(semana: Agenda['semana'] | undefined, quando: Date) {
  if (!semana) return null;
  const f = semana[String(quando.getDay()) as keyof Agenda['semana']];
  if (!f) return 'O pet shop não abre neste dia da semana.';
  const m = quando.getHours() * 60 + quando.getMinutes();
  const ultimo = minutos(f.fim) - LOJA_ANTES_DE_FECHAR_MIN;
  if (m < minutos(f.inicio)) return `Neste dia o pet shop abre às ${f.inicio}.`;
  if (m > ultimo) return `Neste dia o pet shop fecha às ${f.fim}: agende até as ${hhmm(Math.max(ultimo, minutos(f.inicio)))}.`;
  return null;
}

export type Indisponivel = 'sem-agenda' | 'nao-atende-dia' | 'fora-horario' | 'folga' | 'ocupado';

export const motivoIndisponivel: Record<Indisponivel, string> = {
  'sem-agenda': 'Ainda não informou os horários',
  'nao-atende-dia': 'Não atende neste dia da semana',
  'fora-horario': 'Fora do horário de atendimento',
  folga: 'Folga neste dia',
  ocupado: 'Já tem um serviço neste horário',
};

/**
 * Verifica se o prestador atende de `inicio` a `fim`. Null = disponível.
 * O serviço precisa caber inteiro dentro da faixa do dia e não pode sobrepor outra ocupação.
 * `variosDias` (hospedagem): basta a entrada e a saída caírem no horário de atendimento dos seus dias.
 */
export function verificarDisponibilidade(
  agenda: Agenda | undefined | null,
  ocupacoes: Ocupacao[],
  inicio: Date,
  fim: Date,
  variosDias = false,
): Indisponivel | null {
  if (!agenda) return 'sem-agenda';
  const pontas = variosDias ? [inicio, fim] : [inicio];
  for (const d of pontas) {
    if (agenda.bloqueios.includes(dataISO(d))) return 'folga';
    const faixa = agenda.semana[String(d.getDay()) as keyof Agenda['semana']];
    if (!faixa) return 'nao-atende-dia';
    const m = d.getHours() * 60 + d.getMinutes();
    const dur = variosDias ? 0 : (fim.getTime() - inicio.getTime()) / 60_000;
    if (m < minutos(faixa.inicio) || m + dur > minutos(faixa.fim)) return 'fora-horario';
  }
  const a = inicio.getTime();
  const b = fim.getTime();
  if (ocupacoes.some((o) => o.inicio.toMillis() < b && o.fim.toMillis() > a)) return 'ocupado';
  return null;
}

/** Ocupações futuras de todos os prestadores (só prestador, início e fim — nada do tutor). */
export function watchOcupacoesFuturas(cb: (lista: Ocupacao[]) => void) {
  const q = query(collection(db, 'ocupacoes'), where('fim', '>', Timestamp.now()));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ocupacao)), erroListener);
}

export function watchOcupacoesDo(prestadorId: string, cb: (lista: Ocupacao[]) => void) {
  const q = query(collection(db, 'ocupacoes'), where('prestadorId', '==', prestadorId));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ocupacao)), erroListener);
}

/** Fim do serviço: início + duração (pet sitter e transporte contam 1 h na agenda). */
export const fimDoServico = (inicio: Date, duracaoMin: number | null) => new Date(inicio.getTime() + (duracaoMin ?? 60) * 60_000);
