import type { Papel } from './types';

/**
 * Perfil já escolhido antes de criar a conta (ex.: "É um pet shop? Cadastre sua loja" no login).
 * Fica em memória: a tela de escolha de perfil usa e esquece. Vale também para quem entra com Google.
 */
let papelInicial: Papel | null = null;

export const definirPapelInicial = (p: Papel | null) => {
  papelInicial = p;
};

export function lerPapelInicial() {
  const p = papelInicial;
  papelInicial = null;
  return p;
}
