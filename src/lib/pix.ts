/**
 * "Pix Copia e Cola" (BR Code, padrão EMV do Banco Central) gerado no próprio app, sem API:
 * chave Pix do recebedor + valor + identificador (txid). O tutor cola no banco ou lê o QR Code.
 */

/** Remove acentos e símbolos e limita o tamanho (o padrão aceita só ASCII simples). */
function ascii(texto: string, max: number) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .,\-@/]/g, '')
    .trim()
    .slice(0, max);
}

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no campo 63. */
export function crc16(texto: string) {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** txid: até 25 letras/números. Usa o id do pedido para você achar o pagamento no extrato. */
export const txidDoPedido = (pedidoId: string) => `PC${pedidoId.replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 25);

export type TipoChave = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';

export const TIPOS_CHAVE: { valor: TipoChave; rotulo: string }[] = [
  { valor: 'cpf', rotulo: 'CPF' },
  { valor: 'cnpj', rotulo: 'CNPJ' },
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'telefone', rotulo: 'Celular' },
  { valor: 'aleatoria', rotulo: 'Chave aleatória' },
];

/** Chave no formato do DICT: CPF/CNPJ só dígitos, celular +55DDDNÚMERO, e-mail minúsculo. null = inválida. */
export function normalizarChave(tipo: TipoChave, chave: string): string | null {
  const c = chave.trim();
  const d = c.replace(/\D/g, '');
  switch (tipo) {
    case 'cpf':
      return d.length === 11 ? d : null;
    case 'cnpj':
      return d.length === 14 ? d : null;
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 77 ? c.toLowerCase() : null;
    case 'telefone': {
      const n = d.length === 13 && d.startsWith('55') ? d.slice(2) : d;
      return n.length === 11 ? `+55${n}` : null;
    }
    case 'aleatoria':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c) ? c.toLowerCase() : null;
  }
}

export function pixCopiaECola(opts: { chave: string; valorCentavos: number; nome: string; cidade: string; txid: string; descricao?: string }) {
  const conta =
    campo('00', 'br.gov.bcb.pix') + campo('01', opts.chave) + (opts.descricao ? campo('02', ascii(opts.descricao, 40)) : '');
  const corpo =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    campo('54', (opts.valorCentavos / 100).toFixed(2)) +
    campo('58', 'BR') +
    campo('59', ascii(opts.nome, 25) || 'PETRILHA') +
    campo('60', ascii(opts.cidade, 15) || 'BRASIL') +
    campo('62', campo('05', opts.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) +
    '6304';
  return corpo + crc16(corpo);
}
