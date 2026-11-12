import { auth } from './firebase';
import { dataHora, nomesPets, textoDiarias, servicosDoPedido, statusLabel, textoDuracao, textoServicosPetShop } from './format';
import { notificar } from './notificacoes';
import type { Pedido, StatusPedido } from './types';

/** Textos e destinatários das notificações (push + central) de cada evento do app. Nunca lançam erro. */

const primeiro = (nome: string) => nome.split(' ')[0];

function descricao(p: Pick<Pedido, 'tipo' | 'pet' | 'outrosPets' | 'duracaoMin' | 'servicoPetShop' | 'servicosExtras' | 'nomesServicos' | 'diarias'>) {
  if (p.tipo === 'passeio') return `Passeio${p.duracaoMin ? ` de ${textoDuracao(p.duracaoMin)}` : ''} com ${nomesPets(p)}`;
  if (p.tipo === 'transporte') return `${p.servicoPetShop ? textoServicosPetShop(servicosDoPedido(p), p.nomesServicos) : 'Transporte'} de ${p.pet.nome}`;
  return `Hospedagem${p.diarias ? ` de ${textoDiarias(p.diarias)}` : ''} para ${nomesPets(p)}`;
}

/** Tutor fez um pedido → prestador. */
export function avisarNovoPedido(p: Pedido) {
  return notificar(
    p.prestadorId,
    'novo_pedido',
    { titulo: 'Nova solicitação 🐾', corpo: `${primeiro(p.tutorNome)} pediu: ${descricao(p)} · ${dataHora(p.agendadoPara)}`, url: `/pedido/${p.id}` },
    { pedidoId: p.id },
  );
}

/** Tutor pediu um passeio recorrente → prestador (um aviso para a série toda). */
export function avisarNovaSerie(prestadorId: string, tutorNome: string, petNome: string, n: number, primeiroId: string) {
  return notificar(
    prestadorId,
    'novo_pedido',
    { titulo: 'Passeios recorrentes 🔁', corpo: `${primeiro(tutorNome)} pediu ${n} passeios com ${petNome}. Aceite a série de uma vez.`, url: `/pedido/${primeiroId}` },
    { pedidoId: primeiroId },
  );
}

/** Mensagem curta para o tutor a cada etapa do serviço. */
const textoParaTutor: Partial<Record<StatusPedido, (p: Pedido) => string>> = {
  aceito: (p) => `${primeiro(p.prestadorNome)} aceitou: ${descricao(p)}.`,
  recusado: (p) => `${primeiro(p.prestadorNome)} não pode atender. Toque para ver outros prestadores livres no mesmo horário.`,
  expirado: (p) => `${primeiro(p.prestadorNome)} não respondeu a tempo: ${descricao(p).toLowerCase()}. Toque para ver outros prestadores livres.`,
  a_caminho: (p) => `${primeiro(p.prestadorNome)} está a caminho para buscar ${p.pet.nome}.`,
  em_andamento: (p) =>
    p.tipo === 'petsitter'
      ? `${p.pet.nome} chegou na casa de ${primeiro(p.prestadorNome)}. Hospedagem começou 🏡`
      : p.tipo === 'transporte'
        ? `${primeiro(p.prestadorNome)} pegou ${p.pet.nome} e está levando ao ${p.petShopNome ?? 'pet shop'} 🚗`
        : `${p.pet.nome} saiu para passear! 🐕`,
  no_petshop: (p) => `${p.pet.nome} chegou ao ${p.petShopNome ?? 'pet shop'}.`,
  servico_iniciado: (p) => `O serviço de ${p.pet.nome} começou no pet shop.`,
  pronto_retorno: (p) => `${p.pet.nome} está pronto para voltar.`,
  retornando: (p) => `${p.pet.nome} está voltando para casa.`,
  concluido: (p) => `${descricao(p)} concluído. Conte como foi! ⭐`,
};

/** Mudança de status → a outra parte. Cancelamento é do tutor (avisa o prestador); o resto, do prestador. */
export function avisarStatus(p: Pedido, para: StatusPedido) {
  void avisarLoja(p, para);
  if (para === 'cancelado') {
    return notificar(
      p.prestadorId,
      'cancelado',
      { titulo: 'Pedido cancelado', corpo: `${primeiro(p.tutorNome)} cancelou: ${descricao(p)} · ${dataHora(p.agendadoPara)}.`, url: `/pedido/${p.id}` },
      { pedidoId: p.id },
    );
  }
  const texto = textoParaTutor[para];
  if (!texto) return Promise.resolve();
  const tipo = para === 'recusado' || para === 'expirado' ? 'cancelado' : 'status';
  return notificar(p.tutorId, tipo, { titulo: statusLabel(para, p.tipo), corpo: texto(p), url: `/pedido/${p.id}` }, { pedidoId: p.id }, { familia: true });
}

export function avisarMensagem(paraUid: string, deNome: string, texto: string, conversaId: string) {
  return notificar(paraUid, 'mensagem', { titulo: primeiro(deNome), corpo: texto, url: `/chat/${conversaId}` }, { conversaId });
}

export function avisarFoto(p: Pedido, legenda: string) {
  return notificar(
    p.tutorId,
    'foto',
    { titulo: `📷 Foto de ${p.pet.nome}`, corpo: legenda.trim() || `${primeiro(p.prestadorNome)} enviou uma foto.`, url: `/pedido/${p.id}` },
    { pedidoId: p.id },
    { familia: true },
  );
}

export function avisarAvaliacao(p: Pedido, nota: number) {
  return notificar(
    p.prestadorId,
    'avaliacao',
    { titulo: `Nova avaliação ${'⭐'.repeat(nota)}`, corpo: `${primeiro(p.tutorNome)} avaliou ${descricao(p).toLowerCase()}.`, url: `/avaliacoes/${p.prestadorId}` },
    { pedidoId: p.id },
  );
}

/** Admin analisou um documento → prestador. */
export function avisarDocumento(prestadorId: string, titulo: string, aprovado: boolean, motivo: string, verificado: boolean) {
  return notificar(prestadorId, 'documento', {
    titulo: verificado ? 'Perfil verificado ✅' : aprovado ? 'Documento aprovado' : 'Documento recusado',
    corpo: verificado
      ? 'Você ganhou o selo de verificado e aparece primeiro para os tutores.'
      : aprovado
        ? `${titulo} foi aprovado.`
        : `${titulo}: ${motivo}. Envie outra foto.`,
    url: '/documentos',
  });
}

/**
 * Pet shop de destino (transporte): agendamento confirmado ou desmarcado. Quando a loja marca o pet
 * como pronto, avisa também o motorista (o tutor já recebe o aviso normal de status).
 */
function avisarLoja(p: Pedido, para: StatusPedido) {
  if (p.tipo !== 'transporte') return Promise.resolve();
  const servico = `${p.servicoPetShop ? textoServicosPetShop(servicosDoPedido(p), p.nomesServicos) : 'Serviço'} de ${p.pet.nome}`;
  if (p.petShopDonoId && para === 'aceito') {
    return notificar(
      p.petShopDonoId,
      'novo_pedido',
      { titulo: 'Novo agendamento 🐾', corpo: `${servico} · ${dataHora(p.agendadoPara)}. Motorista: ${primeiro(p.prestadorNome)}.`, url: '/loja-agenda' },
      { pedidoId: p.id },
    );
  }
  if (p.petShopDonoId && para === 'cancelado' && p.status !== 'aguardando') {
    return notificar(
      p.petShopDonoId,
      'cancelado',
      { titulo: 'Agendamento cancelado', corpo: `${servico} · ${dataHora(p.agendadoPara)} foi cancelado pelo tutor.`, url: '/loja-agenda' },
      { pedidoId: p.id },
    );
  }
  if (para === 'pronto_retorno' && auth.currentUser?.uid !== p.prestadorId) {
    return notificar(
      p.prestadorId,
      'status',
      { titulo: `${p.pet.nome} está pronto ✅`, corpo: `O ${p.petShopNome ?? 'pet shop'} terminou o serviço. Pode buscar.`, url: `/pedido/${p.id}` },
      { pedidoId: p.id },
    );
  }
  return Promise.resolve();
}
