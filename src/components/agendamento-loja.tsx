import type { Ionicons } from '@expo/vector-icons';

import { statusLabel } from '@/lib/format';
import type { Pedido, StatusPedido } from '@/lib/types';

import { cores } from './ui';

/** Textos e ações dos agendamentos do ponto de vista do pet shop (agenda e detalhes da loja). */

export const PORTE = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' } as const;
export const ESPECIE = { cachorro: 'Cachorro', gato: 'Gato', outro: 'Pet' } as const;

/** Etapas em que a loja age (espelho de ehLoja/transicaoOk em firestore.rules). */
export const ACAO_LOJA: Partial<Record<StatusPedido, { para: StatusPedido; titulo: string; icone: keyof typeof Ionicons.glyphMap }>> = {
  no_petshop: { para: 'servico_iniciado', titulo: 'Iniciar serviço', icone: 'play' },
  servico_iniciado: { para: 'pronto_retorno', titulo: 'Pet pronto para buscar', icone: 'checkmark-done' },
};

/** Visual do status do ponto de vista da loja. */
export function seloLoja(p: Pedido): { texto: string; cor: string; fundo: string } {
  switch (p.status) {
    case 'aguardando':
      return { texto: 'Aguardando motorista', cor: cores.aviso, fundo: cores.avisoClaro };
    case 'aceito':
      return { texto: 'Confirmado', cor: cores.primaria, fundo: cores.primariaClara };
    case 'a_caminho':
      return { texto: 'Motorista buscando o pet', cor: cores.azul, fundo: cores.azulClaro };
    case 'em_andamento':
      return { texto: 'A caminho da loja', cor: cores.azul, fundo: cores.azulClaro };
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

/** Etapas do transporte que interessam à loja, com o nome do ponto de vista dela. */
export const ETAPAS_LOJA: { status: StatusPedido; titulo: string }[] = [
  { status: 'aguardando', titulo: 'Agendamento feito' },
  { status: 'aceito', titulo: 'Motorista confirmou' },
  { status: 'a_caminho', titulo: 'Motorista foi buscar o pet' },
  { status: 'em_andamento', titulo: 'Motorista pegou o pet' },
  { status: 'no_petshop', titulo: 'Pet chegou na loja' },
  { status: 'servico_iniciado', titulo: 'Serviço iniciado' },
  { status: 'pronto_retorno', titulo: 'Pet pronto para buscar' },
  { status: 'retornando', titulo: 'Motorista levou o pet de volta' },
  { status: 'concluido', titulo: 'Pet entregue em casa' },
];
