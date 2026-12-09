import { Timestamp, deleteField, doc, onSnapshot, query, collection, runTransaction, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

import { resumoAgenda } from './agenda';
import { enderecoTexto, type Endereco } from './cep';
import { db } from './firebase';
import { localizarEndereco } from './geo';
import { notificar } from './notificacoes';
import type { Agenda, AjusteFoto, AvaliacaoLoja, Pedido, PetShop, ServicoFixo, ServicoPetShop, ServicoProprio } from './types';

/**
 * Pet shop que se cadastra sozinho: petShops/{uid do dono}. Entra "pendente"; o admin aprova
 * ou recusa (com motivo). Só aprovado aparece para os tutores. Depois de aprovada, o dono muda
 * tudo na hora (nome, endereço, serviços...); só uma loja recusada volta para análise ao salvar.
 * Espelho em firestore.rules.
 */

export const SERVICOS_LOJA: ServicoFixo[] = ['banho', 'tosa', 'banho_tosa', 'unhas', 'higiene', 'veterinario'];
/** Serviços que a loja cria com nome e preço (espelho de firestore.rules, match /petShops). */
export const IDS_PROPRIOS: ServicoProprio[] = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
export const NOME_PROPRIO_MAX = 40;

/** Os serviços que a loja oferece: os fixos na ordem do app, depois os próprios. */
export const servicosDaLoja = (loja: Pick<PetShop, 'servicos'>): ServicoPetShop[] =>
  [...SERVICOS_LOJA, ...IDS_PROPRIOS].filter((s) => loja.servicos[s] != null);
/** Teto por serviço (centavos), espelho das regras. */
export const PRECO_MAX = 1_000_000;

export const STATUS_LOJA = {
  pendente: { rotulo: 'Em análise', texto: 'Estamos conferindo os dados da loja. Costuma levar até 2 dias úteis.', cor: '#E8890C', fundo: '#FDF1E0', icone: 'time' },
  aprovado: { rotulo: 'Aprovada', texto: 'Sua loja aparece para os tutores ao pedir transporte ao pet shop.', cor: '#1E9E6A', fundo: '#E3F3EC', icone: 'checkmark-circle' },
  recusado: { rotulo: 'Ajuste necessário', texto: 'Corrija os dados abaixo e envie de novo para análise.', cor: '#E5484D', fundo: '#FDECEC', icone: 'alert-circle' },
} as const;

/** Lojas antigas (criadas pelo admin) não têm status: contam como aprovadas. */
export const lojaAprovada = (s: Pick<PetShop, 'status'>) => (s.status ?? 'aprovado') === 'aprovado';

export function watchMinhaLoja(uid: string, cb: (l: PetShop | null) => void) {
  return onSnapshot(
    doc(db, 'petShops', uid),
    (s) => cb(s.exists() ? ({ id: s.id, ...s.data() } as PetShop) : null),
    () => cb(null),
  );
}

export function watchLojasPendentes(cb: (l: PetShop[]) => void) {
  return onSnapshot(
    query(collection(db, 'petShops'), where('status', '==', 'pendente')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PetShop)),
    () => cb([]),
  );
}

export interface DadosLoja {
  nome: string;
  endereco: Endereco;
  telefone: string;
  cnpj: string;
  descricao: string;
  semana: Agenda['semana'];
  foto: string | null;
  servicos: Partial<Record<ServicoPetShop, number>>;
  nomesProprios: Partial<Record<ServicoProprio, string>>;
}

/** Cria ou atualiza a loja do dono. A análise é só no cadastro (ou ao corrigir uma loja recusada). */
export async function salvarLoja(uid: string, d: DadosLoja, atual: PetShop | null) {
  const endereco = enderecoTexto(d.endereco);
  // Endereço novo (ou loja sem coordenada): localiza de novo. Falhou? Segue sem distância.
  const geo =
    atual?.geo && atual.endereco === endereco ? atual.geo : await coordenada(endereco, d.endereco.bairro, d.endereco.cidade, d.endereco.uf);
  const dados = {
    nome: d.nome.trim(),
    endereco,
    geo,
    cep: d.endereco.cep,
    rua: d.endereco.rua.trim(),
    numero: d.endereco.numero.trim(),
    complemento: d.endereco.complemento.trim(),
    bairro: d.endereco.bairro.trim(),
    cidade: d.endereco.cidade.trim(),
    uf: d.endereco.uf.trim(),
    telefone: d.telefone.trim(),
    cnpj: d.cnpj.replace(/\D/g, ''),
    descricao: d.descricao.trim(),
    semana: d.semana,
    foto: d.foto,
    // Foto nova: enquadramento volta ao centro.
    ...(d.foto !== (atual?.foto ?? null) && { fotoAjuste: null }),
    horario: resumoAgenda({ semana: d.semana, bloqueios: [] }),
    servicos: d.servicos,
    nomesProprios: d.nomesProprios,
    atualizadoEm: serverTimestamp(),
  };
  if (!atual) {
    await setDoc(doc(db, 'petShops', uid), { ...dados, donoId: uid, status: 'pendente', avaliacao: 0, criadoEm: serverTimestamp() });
    return 'pendente' as const;
  }
  // Loja aprovada muda na hora; só a recusada volta para a fila do admin depois de corrigida.
  const reanalisar = atual.status === 'recusado';
  await updateDoc(doc(db, 'petShops', uid), {
    ...dados,
    ...(reanalisar && { status: 'pendente', motivo: deleteField() }),
  });
  return reanalisar ? ('pendente' as const) : (atual.status ?? 'aprovado');
}

async function coordenada(endereco: string, bairro: string, cidade: string, uf: string) {
  const p = await localizarEndereco(endereco, [bairro, cidade, uf].filter(Boolean).join(', '));
  return p ? { lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 } : null;
}

/** Loja salva antes da distância existir: o dono completa a coordenada ao abrir Minha loja. */
export async function completarGeoLoja(loja: PetShop) {
  if (loja.geo || !loja.donoId) return;
  const geo = await coordenada(loja.endereco, loja.bairro ?? '', loja.cidade ?? '', loja.uf ?? '');
  if (geo) await updateDoc(doc(db, 'petShops', loja.id), { geo, atualizadoEm: serverTimestamp() });
}

/** Enquadramento da foto da loja (não manda para nova análise). */
export function ajustarFotoLoja(uid: string, a: AjusteFoto) {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return updateDoc(doc(db, 'petShops', uid), { fotoAjuste: { x: r(a.x), y: r(a.y), zoom: r(a.zoom) }, atualizadoEm: serverTimestamp() });
}

/** Admin aprova ou recusa (com motivo) e avisa o dono. */
export async function analisarLoja(loja: PetShop, aprovar: boolean, motivo = '') {
  await updateDoc(doc(db, 'petShops', loja.id), aprovar ? { status: 'aprovado', motivo: deleteField() } : { status: 'recusado', motivo: motivo.trim() });
  if (loja.donoId) {
    void notificar(loja.donoId, 'documento', {
      titulo: aprovar ? 'Loja aprovada ✅' : 'Loja precisa de ajuste',
      corpo: aprovar ? `${loja.nome} já aparece para os tutores.` : `${loja.nome}: ${motivo.trim()}`,
      url: '/loja',
    });
  }
}

/** "52.998.224/0001-25" */
export function formatarCnpj(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/** Dígitos verificadores do CNPJ. */
export function cnpjValido(v: string) {
  const d = v.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + Number(d[i]) * p, 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

// ---------- Avaliações da loja ----------

/**
 * Uma avaliação por transporte concluído (avaliacoesLoja/{pedidoId}), separada da do motorista.
 * Média da loja na mesma transação; as regras exigem as duas coisas juntas.
 */
export async function avaliarLoja(pedido: Pedido, nota: number, comentario: string) {
  if (!pedido.petShopId) return;
  const lojaRef = doc(db, 'petShops', pedido.petShopId);
  await runTransaction(db, async (tx) => {
    const loja = (await tx.get(lojaRef)).data() as PetShop;
    const n = loja.avaliacoes ?? 0;
    const media = n ? (loja.avaliacao * n + nota) / (n + 1) : nota;
    tx.set(doc(db, 'avaliacoesLoja', pedido.id), {
      tutorId: pedido.tutorId,
      tutorNome: pedido.tutorNome,
      petShopId: pedido.petShopId,
      nota,
      comentario,
      criadoEm: serverTimestamp(),
    });
    tx.update(lojaRef, { avaliacao: Math.round(media * 100) / 100, avaliacoes: n + 1, ultimaReview: pedido.id });
  });
  if (pedido.petShopDonoId) {
    void notificar(
      pedido.petShopDonoId,
      'avaliacao',
      { titulo: `Nova avaliação ${'⭐'.repeat(nota)}`, corpo: `${pedido.tutorNome.split(' ')[0]} avaliou o atendimento de ${pedido.pet.nome}.`, url: '/loja' },
      { pedidoId: pedido.id },
    );
  }
}

/** Avaliação deste pedido (null = ainda não avaliou). */
export function watchAvaliacaoLojaDoPedido(pedidoId: string, cb: (a: AvaliacaoLoja | null) => void) {
  return onSnapshot(
    doc(db, 'avaliacoesLoja', pedidoId),
    (s) => cb(s.exists() ? ({ id: s.id, ...s.data() } as AvaliacaoLoja) : null),
    () => cb(null),
  );
}

export function watchAvaliacoesLoja(petShopId: string, cb: (lista: AvaliacaoLoja[]) => void) {
  return onSnapshot(
    query(collection(db, 'avaliacoesLoja'), where('petShopId', '==', petShopId)),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as AvaliacaoLoja)
          .sort((a, b) => (b.criadoEm?.toMillis() ?? 0) - (a.criadoEm?.toMillis() ?? 0)),
      ),
    () => cb([]),
  );
}

// ---------- Pausa da agenda ----------

/**
 * Pausa a agenda até `ate` (feriado, lotação): o tutor não agenda nada para antes disso
 * (as regras conferem em agendamentosLoja e nos transportes). `null` reabre.
 */
export function pausarAgenda(lojaId: string, ate: Date | null, motivo = '') {
  return updateDoc(doc(db, 'petShops', lojaId), {
    pausadoAte: ate ? Timestamp.fromDate(ate) : null,
    pausaMotivo: ate ? motivo.trim().slice(0, 80) : '',
  });
}

/** A loja está pausada agora? (pausa que já passou não conta). */
export const lojaPausada = (l: Pick<PetShop, 'pausadoAte'>, agora = Date.now()) => !!l.pausadoAte && l.pausadoAte.toMillis() > agora;

/** Mensagem para quem tenta agendar num horário dentro da pausa; null se pode. */
export function lojaPausadaEm(l: Pick<PetShop, 'pausadoAte' | 'pausaMotivo'>, quando: Date) {
  if (!l.pausadoAte || quando.getTime() >= l.pausadoAte.toMillis()) return null;
  const volta = l.pausadoAte.toDate().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${l.pausaMotivo ? `${l.pausaMotivo}: a` : 'A'} loja não está recebendo agendamentos antes de ${volta}.`;
}

// ---------- Resposta às avaliações ----------

/** A loja responde (ou edita a resposta de) uma avaliação; texto vazio apaga a resposta. */
export function responderAvaliacao(avaliacaoId: string, texto: string) {
  const t = texto.trim().slice(0, 500);
  return updateDoc(doc(db, 'avaliacoesLoja', avaliacaoId), t ? { resposta: t, respondidoEm: serverTimestamp() } : { resposta: deleteField(), respondidoEm: deleteField() });
}
