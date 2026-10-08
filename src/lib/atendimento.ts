import type { Especie, Perfil, Pet, Porte } from './types';

/** Espécies e portes que o prestador atende. Sem a informação (cadastros antigos) = atende todos. */

export const ESPECIES: { valor: Especie; rotulo: string; plural: string }[] = [
  { valor: 'cachorro', rotulo: '🐶 Cães', plural: 'cães' },
  { valor: 'gato', rotulo: '🐱 Gatos', plural: 'gatos' },
  { valor: 'outro', rotulo: '🐾 Outros', plural: 'outros pets' },
];

export const PORTES: { valor: Porte; rotulo: string }[] = [
  { valor: 'pequeno', rotulo: 'Pequeno' },
  { valor: 'medio', rotulo: 'Médio' },
  { valor: 'grande', rotulo: 'Grande' },
];

export const TODAS_ESPECIES = ESPECIES.map((e) => e.valor);
export const TODOS_PORTES = PORTES.map((p) => p.valor);

/** O prestador atende este pet? (espelho da regra em criacaoOk, firestore.rules) */
export function atendePet(p: Pick<Perfil, 'especies' | 'portes'>, pet: Pick<Pet, 'especie' | 'porte'>) {
  return (!p.especies || p.especies.includes(pet.especie)) && (!p.portes || p.portes.includes(pet.porte));
}

const juntar = (itens: string[]) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);

/** "Atende cães e gatos · porte pequeno e médio", ou null se atende todos. */
export function textoAtendimento(p: Pick<Perfil, 'especies' | 'portes'>) {
  const especies = p.especies && p.especies.length < TODAS_ESPECIES.length ? p.especies : null;
  const portes = p.portes && p.portes.length < TODOS_PORTES.length ? p.portes : null;
  if (!especies && !portes) return null;
  const partes = [
    especies ? `Atende ${juntar(ESPECIES.filter((e) => especies.includes(e.valor)).map((e) => e.plural))}` : 'Atende todos os pets',
    portes ? `porte ${juntar(PORTES.filter((x) => portes.includes(x.valor)).map((x) => x.rotulo.toLowerCase()))}` : null,
  ];
  return partes.filter(Boolean).join(' · ');
}

const portePalavra: Record<Porte, string> = { pequeno: 'pequeno', medio: 'médio', grande: 'grande' };

/** "Não atende gatos" / "Não atende porte grande". */
export function motivoNaoAtende(p: Pick<Perfil, 'especies' | 'portes'>, pet: Pick<Pet, 'especie' | 'porte'>) {
  if (p.especies && !p.especies.includes(pet.especie)) return `Não atende ${ESPECIES.find((e) => e.valor === pet.especie)?.plural}`;
  if (p.portes && !p.portes.includes(pet.porte)) return `Não atende porte ${portePalavra[pet.porte]}`;
  return null;
}
