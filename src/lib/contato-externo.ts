/**
 * Detecta tentativa de levar a conversa para fora do app (telefone, WhatsApp, Instagram, Pix direto),
 * para o chat avisar antes de enviar. Não bloqueia: só alerta (endereço de ponto de encontro etc. é normal).
 */
const PADROES: RegExp[] = [
  /(?:\+?55\s*)?\(?\d{2}\)?\s*9?\s*\d{4}[\s.-]?\d{4}/, // telefone
  /\b(whats|whatsapp|wpp|zap|zapzap|wa\.me|telegram)\b/i,
  /\b(insta|instagram|direct)\b/i,
  /@[a-z0-9._]{3,}/i, // @usuario
  /\bpix\b.*\b(chave|direto|pra mim|para mim)\b|\b(chave|direto)\b.*\bpix\b/i,
  /\b(fora do app|por fora|sem o app|sem a taxa|mais barato)\b/i,
];

export const pareceContatoExterno = (texto: string) => PADROES.some((r) => r.test(texto));

export const AVISO_CONTATO_EXTERNO =
  'Combinados fora do app não têm pagamento protegido, devolução em caso de cancelamento, rastreio ao vivo nem avaliação. ' +
  'Negociar o serviço por fora pode levar à suspensão da conta. Enviar mesmo assim?';
