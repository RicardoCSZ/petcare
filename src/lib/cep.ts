export const soDigitos = (s: string) => s.replace(/\D/g, '');

export function mascaraCep(s: string) {
  const d = soDigitos(s).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export interface EnderecoCep {
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export class CepNaoEncontrado extends Error {}

/** Consulta o CEP no ViaCEP (gratuito, sem chave, com CORS). */
export async function buscarCep(cep: string): Promise<EnderecoCep> {
  const d = soDigitos(cep);
  if (d.length !== 8) throw new CepNaoEncontrado();
  const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
  if (!res.ok) throw new Error(`ViaCEP ${res.status}`);
  const data = await res.json();
  // O ViaCEP responde 200 com { erro: "true" } (ou true) para CEP inexistente.
  if (data.erro) throw new CepNaoEncontrado();
  return { rua: data.logradouro ?? '', bairro: data.bairro ?? '', cidade: data.localidade ?? '', uf: data.uf ?? '' };
}

export interface Endereco {
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export const enderecoVazio: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/** "Rua X, 100 - ap 12 - Bairro, Cidade/UF" — o texto que vai para o prestador depois do aceite. */
export function enderecoTexto(e: Endereco) {
  const comp = e.complemento.trim();
  return `${e.rua.trim()}, ${e.numero.trim()}${comp ? ` - ${comp}` : ''} - ${e.bairro.trim()}, ${e.cidade.trim()}/${e.uf.trim()}`;
}

/** Mensagem de erro, ou null quando dá para salvar. `completo` exige rua e número (tutor). */
export function validarEndereco(e: Endereco, completo: boolean): string | null {
  if (soDigitos(e.cep).length !== 8 || !e.cidade) return 'Informe um CEP válido.';
  if (!e.bairro.trim()) return 'Informe o bairro.';
  if (completo && !e.rua.trim()) return 'Informe a rua.';
  if (completo && !e.numero.trim()) return 'Informe o número.';
  return null;
}
