import type { Timestamp } from 'firebase/firestore';

import type { ChavePreco, Entrega, Pedido, Precos, ServicoFixo, ServicoPetShop, ServicoProprio, StatusPedido, TipoServico } from './types';

export function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function dataHora(t: Timestamp | Date | undefined | null) {
  if (!t) return '';
  const d = t instanceof Date ? t : t.toDate();
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function hora(t: Timestamp | undefined) {
  return t ? t.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
}

export const servicoLabel: Record<TipoServico, { emoji: string; titulo: string }> = {
  passeio: { emoji: '🐕', titulo: 'Passeio' },
  transporte: { emoji: '🚗', titulo: 'Transporte Pet Shop' },
  petsitter: { emoji: '🏡', titulo: 'Hospedagem' },
};

export const chavePrecoLabel: Record<ChavePreco, string> = {
  passeio30: 'Passeio 30 min (e cada meia hora extra)',
  passeio60: 'Passeio 1 hora (cobrado por hora)',
  transporte: 'Transporte (ida e volta)',
  petsitter: 'Diária de hospedagem (pet na sua casa)',
};

/** Até 3 pets no mesmo passeio ou visita de pet sitter (espelho de outrosOk em firestore.rules). */
export const MAX_PETS = 3;
export const servicoAceitaVariosPets = (t: TipoServico) => t === 'passeio' || t === 'petsitter';

/**
 * Valor com os pets a mais; null se o prestador não cobra (= não aceita) pet adicional.
 * `vezes`: hospedagem cobra o pet a mais por diária.
 */
export function valorComPets(base: number, precos: Precos | undefined, extras: number, vezes = 1) {
  if (!extras) return base;
  return precos?.petExtra ? base + precos.petExtra * extras * vezes : null;
}

/** Hospedagem: de 1 a 30 diárias de 24 h (espelho de valorOk em firestore.rules). */
export const MAX_DIARIAS = 30;
export const diariasDe = (duracaoMin: number | null | undefined) => Math.min(MAX_DIARIAS, Math.max(1, Math.round((duracaoMin ?? 1440) / 1440)));
export const textoDiarias = (n: number) => `${n} diária${n > 1 ? 's' : ''}`;

/** Quem leva o pet até a casa do cuidador (hospedagem). */
export const entregaLabel: Record<Entrega, string> = {
  tutor: 'Eu levo e busco',
  cuidador: 'Cuidador busca e devolve',
};

/** "Thor", "Thor e Mel", "Thor, Mel e Bob". */
export function nomesPets(p: { pet: { nome: string }; outrosPets?: { nome: string }[] }) {
  const n = [p.pet.nome, ...(p.outrosPets ?? []).map((x) => x.nome)];
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}

/** Chaves de preço que cada serviço exige no perfil do prestador. */
export const chavesDoServico: Record<TipoServico, ChavePreco[]> = {
  passeio: ['passeio30', 'passeio60'],
  transporte: ['transporte'],
  petsitter: ['petsitter'],
};

/** Durações de passeio aceitas: de 30 min a 4 h, de meia em meia hora (espelhado em firestore.rules). */
export const DURACAO_MIN = 30;
export const DURACAO_MAX = 240;

/** "30 min", "1h", "1h30" */
export function textoDuracao(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export interface Orcamento {
  /** Centavos. */
  valor: number;
  /** Passeio: horas inteiras (preço de 1 h cada) + meia hora extra (preço de 30 min). */
  horas?: number;
  meias?: number;
}

/**
 * Preço do serviço para um prestador, ou null se ele não cobra essa variação.
 * Passeio: horas × preço de 1 h + (meia hora extra ? preço de 30 min : 0). As regras refazem a conta.
 */
export function orcamento(precos: Precos | undefined, tipo: TipoServico, duracaoMin?: number | null): Orcamento | null {
  if (tipo === 'petsitter') {
    const v = precos?.petsitter;
    return v != null ? { valor: v * diariasDe(duracaoMin) } : null;
  }
  if (tipo !== 'passeio') {
    const v = precos?.[tipo];
    return v != null ? { valor: v } : null;
  }
  const d = duracaoMin ?? 60;
  const horas = Math.floor(d / 60);
  const meias = d % 60 ? 1 : 0;
  const p60 = precos?.passeio60;
  const p30 = precos?.passeio30;
  if ((horas && p60 == null) || (meias && p30 == null)) return null;
  return { valor: horas * (p60 ?? 0) + meias * (p30 ?? 0), horas, meias };
}

export const servicoPetShopLabel: Record<ServicoFixo, { emoji: string; titulo: string }> = {
  banho: { emoji: '🛁', titulo: 'Banho' },
  tosa: { emoji: '✂️', titulo: 'Tosa' },
  banho_tosa: { emoji: '✂️', titulo: 'Banho + Tosa' },
  veterinario: { emoji: '🩺', titulo: 'Veterinário' },
  unhas: { emoji: '💅', titulo: 'Corte de unhas' },
  higiene: { emoji: '🦷', titulo: 'Higiene' },
};

/** Serviço criado pela loja (p1 a p8), com nome próprio. */
export const ehProprio = (s: string): s is ServicoProprio => /^p[1-8]$/.test(s);

type Nomes = Partial<Record<ServicoProprio, string>> | undefined;

/** Nome do serviço: o fixo pelo rótulo do app; o próprio pelo nome que a loja deu. */
export const nomeServico = (s: ServicoPetShop, nomes?: Nomes) => (ehProprio(s) ? (nomes?.[s] ?? 'Serviço da loja') : servicoPetShopLabel[s].titulo);
export const emojiServico = (s: ServicoPetShop) => (ehProprio(s) ? '⭐' : servicoPetShopLabel[s].emoji);

/** Serviços de pet shop num mesmo transporte (o principal + até 3). */
export const MAX_SERVICOS_PETSHOP = 4;
/** "Banho + Tosa" já inclui banho e tosa: não dá para marcar junto. */
export const servicosQueExcluem: Partial<Record<ServicoPetShop, ServicoPetShop[]>> = {
  banho_tosa: ['banho', 'tosa'],
  banho: ['banho_tosa'],
  tosa: ['banho_tosa'],
};

export function servicosDoPedido(p: { servicoPetShop?: ServicoPetShop | null; servicosExtras?: ServicoPetShop[] }): ServicoPetShop[] {
  return p.servicoPetShop ? [p.servicoPetShop, ...(p.servicosExtras ?? [])] : [];
}

export const textoServicosPetShop = (s: ServicoPetShop[], nomes?: Nomes) => s.map((x) => nomeServico(x, nomes)).join(', ');

/** Soma dos preços na tabela do pet shop (null se algum não existe mais). */
export function precoServicos(tabela: Partial<Record<ServicoPetShop, number>>, s: ServicoPetShop[]) {
  let total = 0;
  for (const x of s) {
    const v = tabela[x];
    if (v == null) return null;
    total += v;
  }
  return total;
}

/** Parâmetro de rota "banho,unhas" → lista válida, sem repetidos. */
export function lerServicosParam(v: string | undefined): ServicoPetShop[] {
  return [...new Set((v ?? '').split(','))].filter((x): x is ServicoPetShop => x in servicoPetShopLabel || ehProprio(x)).slice(0, MAX_SERVICOS_PETSHOP);
}

export function statusLabel(status: StatusPedido, tipo: TipoServico) {
  const map: Record<StatusPedido, string> = {
    aguardando: 'Aguardando prestador',
    aceito: 'Aceito',
    recusado: 'Recusado',
    expirado: 'Sem resposta',
    a_caminho: tipo === 'petsitter' ? 'Indo buscar o pet' : 'Prestador a caminho',
    em_andamento: tipo === 'petsitter' ? 'Hospedado com o cuidador' : tipo === 'transporte' ? 'Levando ao pet shop' : 'Passeio em andamento',
    no_petshop: 'Chegou ao Pet Shop',
    servico_iniciado: 'Serviço iniciado',
    pronto_retorno: 'Pronto para retornar',
    retornando: 'Retornando para casa',
    concluido: 'Concluído',
    cancelado: 'Cancelado',
  };
  return map[status];
}

/** Rótulo do botão que o prestador toca para ir ao próximo status. */
export const acaoPrestador: Partial<Record<StatusPedido, string>> = {
  a_caminho: 'Estou a caminho',
  em_andamento: 'Iniciar',
  no_petshop: 'Cheguei ao Pet Shop',
  servico_iniciado: 'Serviço iniciado',
  pronto_retorno: 'Pet pronto',
  retornando: 'Voltando para casa',
  concluido: 'Concluir',
};

/**
 * Sequência de status de cada serviço depois de aceito.
 * Espelhada em firestore.rules (função proximo) — mantenha as duas iguais.
 */
export const fluxoStatus: Record<TipoServico, StatusPedido[]> = {
  passeio: ['aguardando', 'aceito', 'a_caminho', 'em_andamento', 'concluido'],
  petsitter: ['aguardando', 'aceito', 'a_caminho', 'em_andamento', 'concluido'],
  transporte: ['aguardando', 'aceito', 'a_caminho', 'em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando', 'concluido'],
};

/** Etapas deste pedido: na hospedagem em que o tutor leva o pet, não há "indo buscar". */
export function fluxoDoPedido(p: Pick<Pedido, 'tipo' | 'entrega'>): StatusPedido[] {
  return p.tipo === 'petsitter' && p.entrega === 'tutor' ? fluxoStatus.petsitter.filter((s) => s !== 'a_caminho') : fluxoStatus[p.tipo];
}

export function proximoStatus(p: Pick<Pedido, 'tipo' | 'entrega'>, atual: StatusPedido): StatusPedido | null {
  if (atual === 'aguardando') return null; // aceitar/recusar é decisão, não avanço
  const fluxo = fluxoDoPedido(p);
  const i = fluxo.indexOf(atual);
  return i >= 0 && i < fluxo.length - 1 ? fluxo[i + 1] : null;
}

export const statusFinais: StatusPedido[] = ['concluido', 'cancelado', 'recusado', 'expirado'];
/** Terminaram sem o serviço acontecer. */
export const statusDesfeitos: StatusPedido[] = ['cancelado', 'recusado', 'expirado'];

/** O prestador tem 48 h para responder — ou até o horário do serviço, o que vier antes. */
export const HORAS_RESPOSTA = 48;

/** Tutor não cancela pedido aceito a menos disso do horário (espelho de firestore.rules). */
export const MIN_ANTES_CANCELAR = 30;
/** …a não ser que o prestador não tenha começado até 1 h depois do horário (não compareceu). */
export const MIN_NAO_COMPARECEU = 60;

/** Aguardando: sempre. Aceito: até 30 min antes, ou 1 h depois do horário sem o serviço começar. */
export function podeCancelar(p: Pick<Pedido, 'status' | 'agendadoPara'>, agora = Date.now()) {
  if (p.status === 'aguardando') return true;
  if (p.status !== 'aceito') return false;
  const t = p.agendadoPara.toMillis();
  return agora < t - MIN_ANTES_CANCELAR * 60_000 || agora >= t + MIN_NAO_COMPARECEU * 60_000;
}

/** Fim do prazo de resposta de um pedido aguardando (ms), ou null se ainda sem horário do servidor. */
export function prazoResposta(p: Pick<Pedido, 'tempos' | 'agendadoPara'>) {
  const criado = p.tempos.aguardando?.toMillis?.();
  if (!criado) return null;
  return Math.min(criado + HORAS_RESPOSTA * 3_600_000, p.agendadoPara.toMillis());
}

export function vencido(p: Pick<Pedido, 'status' | 'tempos' | 'agendadoPara'>, agora = Date.now()) {
  const prazo = p.status === 'aguardando' ? prazoResposta(p) : null;
  return prazo !== null && agora >= prazo;
}
export const ativo = (s: StatusPedido) => !statusFinais.includes(s);

/** (11) 98888-7777 */
export function mascaraTelefone(s: string) {
  const d = s.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "30,50" → 3050 centavos; inválido → null. */
export function parseReais(txt: string): number | null {
  const n = Number(txt.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
