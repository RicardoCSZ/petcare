import { LinearGradient } from 'expo-linear-gradient';

import type { TipoServico } from '@/lib/types';

import { IconePasseioAnimado } from './icone-passeio';
import { IconePetSitterAnimado } from './icone-petsitter';
import { IconeTransporteAnimado } from './icone-transporte';
import { visualServico } from './visual';

/** Fundo claro de cada serviço (do claro da marca a um tom um pouco mais forte). */
const FUNDO: Record<TipoServico, [string, string]> = {
  passeio: ['#E6F3EE', '#CDE9DD'],
  transporte: ['#E6EEFB', '#CFE0FA'],
  petsitter: ['#F0EAFC', '#E2D6FA'],
};

/** Topo das telas de pedido: o mesmo ícone animado do cartão da tela inicial, em tamanho grande. */
export function BannerServico({ tipo }: { tipo: TipoServico }) {
  const cor = visualServico[tipo].cor;
  const icone =
    tipo === 'passeio' ? (
      <IconePasseioAnimado tamanho={124} cor={cor} />
    ) : tipo === 'transporte' ? (
      <IconeTransporteAnimado tamanho={124} cor={cor} />
    ) : (
      <IconePetSitterAnimado tamanho={124} cor={cor} />
    );
  return (
    <LinearGradient colors={FUNDO[tipo]} style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
      {icone}
    </LinearGradient>
  );
}
