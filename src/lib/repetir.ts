import type { Href } from 'expo-router';

import type { Pedido, ServicoPetShop, TipoServico } from './types';

/**
 * "Repetir pedido": guarda um modelo em memória (como o rascunho) e o formulário do serviço
 * começa preenchido com ele — pet, duração, pet shop, observações, horário e prestador preferido.
 */
export interface ModeloPedido {
  tipo: TipoServico;
  petId: string;
  duracaoMin: number | null;
  petShopId: string | null;
  servicoPetShop: ServicoPetShop | null;
  servicosExtras?: ServicoPetShop[];
  rotina?: string[];
  observacoes: string;
  prestadorId: string;
  prestadorNome: string;
  /** Horário de início do pedido original ("HH:MM"). */
  hora: string;
}

let modelo: ModeloPedido | null = null;

const pad = (n: number) => String(n).padStart(2, '0');

/** Prepara o modelo e devolve a rota do formulário do serviço. */
export function repetirPedido(p: Pedido): Href {
  const d = p.agendadoPara.toDate();
  modelo = {
    tipo: p.tipo,
    petId: p.petId,
    duracaoMin: p.duracaoMin,
    petShopId: p.petShopId,
    servicoPetShop: p.servicoPetShop,
    servicosExtras: p.servicosExtras,
    rotina: p.rotina,
    observacoes: p.observacoes ?? '',
    prestadorId: p.prestadorId,
    prestadorNome: p.prestadorNome,
    hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
  if (p.tipo === 'transporte' && p.petShopId && p.servicoPetShop) {
    return { pathname: '/solicitar/petshop', params: { shop: p.petShopId, servico: [p.servicoPetShop, ...(p.servicosExtras ?? [])].join(',') } };
  }
  return p.tipo === 'petsitter' ? '/solicitar/petsitter' : '/solicitar/passeio';
}

/** Modelo para o formulário deste tipo de serviço (ou null). Não apaga: o formulário pode remontar. */
export function lerModelo(tipo: TipoServico): ModeloPedido | null {
  return modelo?.tipo === tipo ? modelo : null;
}

export function limparModelo() {
  modelo = null;
}

/** Próximo início possível no horário `hora` (hoje, se ainda dá com 30 min de antecedência; senão amanhã). */
export function proximoNoHorario(hora: string) {
  const [h, m] = hora.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() < Date.now() + 30 * 60_000) d.setDate(d.getDate() + 1);
  return d;
}
