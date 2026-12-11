import {
  collection,
  increment,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QuerySnapshot,
  type WriteBatch,
} from 'firebase/firestore';

import { db, erroListener } from './firebase';
import { fimDoServico } from './agenda';
import { avisarAvaliacao, avisarNovoPedido, avisarStatus } from './avisos';
import { abrirConversa } from './chat';
import { localizarBairro, localizarEndereco, type LocalServico } from './geo';
import { emDestaque } from './indicacao';
import { diariasDe, ehProprio, orcamento, precoServicos, statusDesfeitos, valorComPets, vencido } from './format';
import { meuVeiculo } from './verificacao';
import type {
  AjusteFoto,
  Contato,
  Entrega,
  Pedido,
  PedidoPrivado,
  Perfil,
  Pet,
  PetResumo,
  PetShop,
  Review,
  ServicoPetShop,
  StatusPedido,
  TipoServico,
} from './types';

const docs = <T>(snap: QuerySnapshot<DocumentData>) => snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);

const maisRecente = (a: Pedido, b: Pedido) =>
  (b.agendadoPara?.toMillis() ?? 0) - (a.agendadoPara?.toMillis() ?? 0);

// ---------- Perfis ----------

export function watchPerfil(uid: string, cb: (p: Perfil | null) => void) {
  return onSnapshot(doc(db, 'users', uid), (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as Perfil) : null), erroListener);
}

export async function getPerfil(uid: string) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Perfil) : null;
}

/** Primeiro save do perfil: campos de confiança precisam nascer zerados (regras). */
export function criarPerfil(uid: string, dados: Pick<Perfil, 'papel' | 'nome'>) {
  return setDoc(doc(db, 'users', uid), {
    ...dados,
    onboarded: false,
    verificado: false,
    avaliacao: 0,
    avaliacoes: 0,
    criadoEm: serverTimestamp(),
  });
}

/** Apresentação inicial vista (src/app/boas-vindas.tsx): não aparece de novo, em nenhum aparelho. */
export const marcarApresentacaoVista = (uid: string) => updateDoc(doc(db, 'users', uid), { apresentacaoVista: true });

/** O dono só pode abrir mão do selo (verificado: false), nunca se dar (regras). */
type CamposEditaveis = Omit<Perfil, 'id' | 'papel' | 'verificado' | 'avaliacao' | 'avaliacoes'> & { verificado?: false };

export async function salvarPerfil(uid: string, perfil: Partial<CamposEditaveis>, contato?: Contato) {
  if (contato) await setDoc(doc(db, 'contacts', uid), contato, { merge: true });
  // Mudou a região: recalcula o centro do bairro (se o mapa falhar, mantém o anterior).
  const geo = perfil.cidade ? await localizarBairro(perfil.bairro ?? '', perfil.cidade, perfil.uf ?? '') : null;
  await updateDoc(doc(db, 'users', uid), { ...perfil, ...(geo && { geo }), atualizadoEm: serverTimestamp() });
}

/** Perfis antigos sem coordenada: calcula uma vez, ao abrir o app. */
export async function completarGeo(uid: string, p: Perfil) {
  if (p.geo || !p.cidade) return;
  const geo = await localizarBairro(p.bairro ?? '', p.cidade, p.uf ?? '');
  if (geo) await updateDoc(doc(db, 'users', uid), { geo }).catch(() => {});
}

export function watchContato(uid: string, cb: (c: Contato | null) => void) {
  return onSnapshot(
    doc(db, 'contacts', uid),
    (snap) => cb(snap.exists() ? (snap.data() as Contato) : null),
    () => cb(null),
  );
}

export function watchPrestadores(tipo: TipoServico, cb: (lista: Perfil[]) => void) {
  const q = query(
    collection(db, 'users'),
    where('papel', '==', 'prestador'),
    where('servicos', 'array-contains', tipo),
  );
  return onSnapshot(q, (snap) =>
    cb(
      docs<Perfil>(snap)
        .filter((p) => p.onboarded)
        // Transporte só com CNH e CRLV aprovados (as regras também recusam o pedido).
        .filter((p) => tipo !== 'transporte' || p.transporteOk)
        // Em destaque (indique e ganhe) primeiro, depois verificados, depois melhor avaliação.
        .sort(
          (a, b) =>
            Number(emDestaque(b, Date.now())) - Number(emDestaque(a, Date.now())) ||
            Number(!!b.verificado) - Number(!!a.verificado) ||
            (b.avaliacao ?? 0) - (a.avaliacao ?? 0),
        ),
    ),
    erroListener,
  );
}

export function watchTodosPrestadores(cb: (lista: Perfil[]) => void) {
  const q = query(collection(db, 'users'), where('papel', '==', 'prestador'));
  return onSnapshot(q, (snap) => cb(docs<Perfil>(snap).sort((a, b) => a.nome.localeCompare(b.nome))), erroListener);
}

// ---------- Admin ----------

export function watchIsAdmin(uid: string, cb: (isAdmin: boolean) => void) {
  return onSnapshot(
    doc(db, 'admins', uid),
    (snap) => cb(snap.exists()),
    () => cb(false),
  );
}


// ---------- Pets ----------

export function watchMeusPets(uid: string, cb: (pets: Pet[]) => void) {
  const q = query(collection(db, 'pets'), where('donoId', '==', uid));
  return onSnapshot(q, (snap) => cb(docs<Pet>(snap).sort((a, b) => a.nome.localeCompare(b.nome))), erroListener);
}

export function watchPet(id: string, cb: (pet: Pet | null) => void) {
  return onSnapshot(
    doc(db, 'pets', id),
    (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as Pet) : null),
    () => cb(null),
  );
}

/** Firestore rejeita `undefined`: remove campos opcionais vazios. */
function semUndefined<T extends object>(o: T) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export async function salvarPet(pet: Omit<Pet, 'id'>, id?: string) {
  const ref = id ? doc(db, 'pets', id) : doc(collection(db, 'pets'));
  await setDoc(ref, semUndefined({ ...pet, atualizadoEm: serverTimestamp() }));
  return ref.id;
}

/** Troca (ou remove, com null) só a foto do pet. */
/** Foto nova sempre começa centralizada. */
export function atualizarFotoPet(id: string, foto: string | null) {
  return updateDoc(doc(db, 'pets', id), { foto, fotoAjuste: null, atualizadoEm: serverTimestamp() });
}

export function ajustarFotoPet(id: string, ajuste: AjusteFoto) {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return updateDoc(doc(db, 'pets', id), { fotoAjuste: { x: r(ajuste.x), y: r(ajuste.y), zoom: r(ajuste.zoom) }, atualizadoEm: serverTimestamp() });
}

export function excluirPet(id: string) {
  return deleteDoc(doc(db, 'pets', id));
}

export function resumoPet(p: Pet): PetResumo {
  return semUndefined({
    nome: p.nome,
    foto: p.foto ?? null,
    especie: p.especie,
    raca: p.raca,
    porte: p.porte,
    pesoKg: p.pesoKg,
    temperamento: p.temperamento,
    vacinas: p.vacinas,
    castrado: p.castrado,
    observacoes: p.observacoes,
    necessidadesEspeciais: p.necessidadesEspeciais,
  });
}

// ---------- Pet shops ----------

export function watchPetShops(cb: (lista: PetShop[]) => void) {
  // Só lojas aprovadas (as antigas, sem status, contam como aprovadas).
  return onSnapshot(collection(db, 'petShops'), (snap) =>
    cb(
      docs<PetShop>(snap)
        .filter((s) => (s.status ?? 'aprovado') === 'aprovado')
        .sort((a, b) => b.avaliacao - a.avaliacao),
    ),
    erroListener,
  );
}

// ---------- Pedidos ----------

export interface NovoPedido {
  tipo: TipoServico;
  tutor: Perfil;
  contato: Contato;
  prestador: Perfil;
  pet: Pet;
  /** Pets a mais no mesmo pedido. */
  outrosPets?: Pet[];
  agendadoPara: Date;
  duracaoMin: number | null;
  petShop: PetShop | null;
  servicoPetShop: ServicoPetShop | null;
  /** Serviços a mais no mesmo pet shop. */
  servicosExtras?: ServicoPetShop[];
  /** Pet sitter: itens da visita. */
  rotina?: string[];
  /** Hospedagem: quem leva o pet. */
  entrega?: Entrega;
  /** Pedido recusado/expirado que este substitui. */
  substituiDe?: string;
  /** Endereço do serviço (padrão: o do cadastro). Vai para pedidoPrivado. */
  endereco: string;
  observacoes: string;
  /** Passeio recorrente. */
  serieId?: string;
  /** Coordenada já calculada (série); ausente = localiza aqui. */
  geo?: LocalServico | null;
  /** false = sem push por pedido (a série manda um resumo). */
  avisar?: boolean;
}

/**
 * Pedido + pedidoPrivado no mesmo batch. O pedido mostra só o bairro;
 * endereço completo fica em pedidoPrivado, liberado ao prestador ao aceitar. O telefone não é
 * compartilhado (contato pelo chat do app); só a equipe vê, em contacts/{uid}.
 * As regras recalculam preço (perfil do prestador / tabela do pet shop) e rejeitam divergências.
 */
export async function criarPedido(n: NovoPedido) {
  const orc = orcamento(n.prestador.precos, n.tipo, n.duracaoMin);
  if (!orc) throw new Error('Prestador sem preço para este serviço.');
  const outros = n.outrosPets ?? [];
  const diarias = n.tipo === 'petsitter' ? diariasDe(n.duracaoMin) : null;
  const valor = valorComPets(orc.valor, n.prestador.precos, outros.length, diarias ?? 1);
  if (valor == null) throw new Error('Prestador não atende mais de um pet.');
  const extras = n.servicoPetShop ? (n.servicosExtras ?? []) : [];
  const valorPetShop = n.petShop && n.servicoPetShop ? precoServicos(n.petShop.servicos, [n.servicoPetShop, ...extras]) : null;
  // Serviços próprios da loja: o pedido guarda o nome do momento (as regras conferem com a loja).
  const proprios = n.servicoPetShop ? [n.servicoPetShop, ...extras].filter(ehProprio) : [];
  const nomesServicos = Object.fromEntries(proprios.map((s) => [s, n.petShop?.nomesProprios?.[s] ?? '']));

  const bairro = [n.tutor.bairro, n.tutor.cidade].filter(Boolean).join(', ');
  // Coordenada do endereço para o check-in do prestador (não bloqueia o pedido se o mapa falhar).
  const geo = n.geo !== undefined ? n.geo : await localizarEndereco(n.endereco, bairro);

  const ref = doc(collection(db, 'pedidos'));
  const batch = writeBatch(db);
  batch.set(ref, {
    tipo: n.tipo,
    tutorId: n.tutor.id,
    tutorNome: n.tutor.nome,
    prestadorId: n.prestador.id,
    prestadorNome: n.prestador.nome,
    petId: n.pet.id,
    pet: resumoPet(n.pet),
    bairro,
    agendadoPara: Timestamp.fromDate(n.agendadoPara),
    duracaoMin: diarias ? diarias * 1440 : n.duracaoMin,
    ...(diarias && { diarias, entrega: n.entrega ?? 'cuidador' }),
    chavePreco: n.tipo === 'passeio' ? 'passeio' : n.tipo,
    valor,
    ...(outros.length && { outrosPetIds: outros.map((x) => x.id), outrosPets: outros.map(resumoPet) }),
    ...(n.tipo === 'passeio' && { horas: orc.horas, meias: orc.meias }),
    petShopId: n.petShop?.id ?? null,
    petShopNome: n.petShop?.nome ?? null,
    servicoPetShop: n.servicoPetShop,
    ...(n.petShop?.donoId && { petShopDonoId: n.petShop.donoId }),
    ...(extras.length && { servicosExtras: extras }),
    ...(proprios.length && { nomesServicos }),
    ...(n.tipo === 'petsitter' && n.rotina?.length && { rotina: n.rotina }),
    ...(n.substituiDe && { substituiDe: n.substituiDe }),
    valorPetShop,
    status: 'aguardando',
    tempos: { aguardando: serverTimestamp() },
    avaliado: false,
    observacoes: n.observacoes.trim(),
    ...(n.serieId && { serieId: n.serieId }),
  });
  // Reserva pública do horário (só prestador, início e fim): é o que impede marcar dois serviços juntos.
  batch.set(doc(db, 'ocupacoes', ref.id), {
    prestadorId: n.prestador.id,
    inicio: Timestamp.fromDate(n.agendadoPara),
    fim: Timestamp.fromDate(fimDoServico(n.agendadoPara, diarias ? diarias * 1440 : n.duracaoMin)),
  });
  // Conversa tutor ↔ prestador nasce com o pedido (ou é religada a ele, se já existia).
  await abrirConversa(
    { id: ref.id, tutorId: n.tutor.id, tutorNome: n.tutor.nome, prestadorId: n.prestador.id, prestadorNome: n.prestador.nome },
    batch,
  );
  batch.set(doc(db, 'pedidoPrivado', ref.id), {
    tutorId: n.tutor.id,
    prestadorId: n.prestador.id,
    endereco: n.endereco.trim(),
    ...(geo && { geo }),
  } satisfies PedidoPrivado);
  await batch.commit();
  // Avisa o prestador (não bloqueia: o pedido já está salvo).
  if (n.avisar !== false) void avisarNovoPedido({
    id: ref.id,
    tipo: n.tipo,
    pet: resumoPet(n.pet),
    duracaoMin: n.duracaoMin,
    servicoPetShop: n.servicoPetShop,
    servicosExtras: extras,
    tutorNome: n.tutor.nome,
    prestadorId: n.prestador.id,
    agendadoPara: Timestamp.fromDate(n.agendadoPara),
  } as Pedido);
  return ref.id;
}

export function watchPedidosTutor(uid: string, cb: (lista: Pedido[]) => void) {
  const q = query(collection(db, 'pedidos'), where('tutorId', '==', uid));
  return onSnapshot(q, (snap) => cb(expirarVencidos(docs<Pedido>(snap).sort(maisRecente))), erroListener);
}

export function watchPedidosPrestador(uid: string, cb: (lista: Pedido[]) => void) {
  const q = query(collection(db, 'pedidos'), where('prestadorId', '==', uid));
  return onSnapshot(q, (snap) => cb(expirarVencidos(docs<Pedido>(snap).sort(maisRecente))), erroListener);
}

/** Painel do pet shop: transportes que têm a loja como destino (sem expirar: a loja não decide prazos). */
export function watchPedidosLoja(uid: string, cb: (lista: Pedido[]) => void) {
  const q = query(collection(db, 'pedidos'), where('petShopDonoId', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(docs<Pedido>(snap).sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis())),
    () => cb([]),
  );
}

export function watchPedido(id: string, cb: (p: Pedido | null) => void) {
  return onSnapshot(
    doc(db, 'pedidos', id),
    (snap) => cb(snap.exists() ? expirarVencidos([{ id: snap.id, ...snap.data() } as Pedido])[0] : null),
    () => cb(null),
  );
}

// ---------- Pedidos sem resposta ----------

const expirando = new Set<string>();

/**
 * Sem servidor, quem abrir o app primeiro (tutor ou prestador) marca como "expirado" o pedido que
 * passou do prazo de resposta; as regras conferem o prazo pelo relógio do servidor. Libera o horário
 * e soma 1 em "sem resposta" no perfil do prestador, tudo no mesmo batch.
 */
function expirarVencidos(lista: Pedido[]) {
  for (const p of lista) {
    if (!vencido(p) || expirando.has(p.id)) continue;
    expirando.add(p.id);
    mudarStatus(p, 'expirado').catch(() => {
      // A outra parte expirou antes, ou o relógio deste aparelho está adiantado: tenta mais tarde.
      setTimeout(() => expirando.delete(p.id), 5 * 60_000);
    });
  }
  return lista;
}

/** Lê os dados privados; para o prestador só funciona depois de aceitar (regras). */
export async function getPedidoPrivado(id: string) {
  try {
    const snap = await getDoc(doc(db, 'pedidoPrivado', id));
    return snap.exists() ? (snap.data() as PedidoPrivado) : null;
  } catch {
    return null;
  }
}

/** Contador do prestador que a transição alimenta (aceite, conclusão, cancelamento após aceite). */
function contadorDa(de: StatusPedido, para: StatusPedido) {
  if (de === 'aguardando' && para === 'aceito') return 'aceitos';
  if (para === 'concluido') return 'concluidos';
  if (de === 'aceito' && para === 'cancelado') return 'cancelados';
  if (para === 'expirado') return 'semResposta';
  return null;
}

/**
 * Muda o status registrando o horário do servidor. Quando a transição conta nas estatísticas do
 * prestador, o incremento vai no mesmo batch — as regras exigem as duas coisas juntas.
 */
export async function mudarStatus(pedido: Pedido, status: StatusPedido, junto?: (batch: WriteBatch) => void, { avisar = true } = {}) {
  // Transporte aceito leva o carro do CRLV aprovado (o tutor confere modelo, cor e placa na busca).
  let veiculo: { modelo: string; cor: string; placa: string } | undefined;
  if (pedido.tipo === 'transporte' && pedido.status === 'aguardando' && status === 'aceito') {
    const v = await meuVeiculo(pedido.prestadorId);
    if (!v) throw new Error('sem-crlv');
    veiculo = { modelo: v.modelo, cor: v.cor, placa: v.placa };
  }
  // Hospedagem em que o tutor leva o pet: o aceite libera ao tutor o endereço do cuidador (o do cadastro).
  let enderecoCuidador: string | undefined;
  if (pedido.tipo === 'petsitter' && pedido.entrega === 'tutor' && pedido.status === 'aguardando' && status === 'aceito') {
    enderecoCuidador = (await getDoc(doc(db, 'contacts', pedido.prestadorId))).data()?.endereco;
    if (!enderecoCuidador || enderecoCuidador.trim().length < 5) throw new Error('sem-endereco');
  }
  const batch = writeBatch(db);
  junto?.(batch); // ex.: check-out na conclusão
  batch.update(doc(db, 'pedidos', pedido.id), {
    status,
    [`tempos.${status}`]: serverTimestamp(),
    ...(veiculo && { veiculo }),
    ...(enderecoCuidador && { enderecoCuidador }),
  });
  // Não vai mais acontecer: libera o horário na agenda do prestador.
  if (statusDesfeitos.includes(status)) batch.delete(doc(db, 'ocupacoes', pedido.id));
  const contador = contadorDa(pedido.status, status);
  if (contador) {
    batch.update(doc(db, 'users', pedido.prestadorId), { [contador]: increment(1), statsPedido: `${pedido.id}:${status}` });
  }
  await batch.commit();
  if (avisar) void avisarStatus(pedido, status);
}

// ---------- Avaliações ----------

/**
 * Uma avaliação por pedido (reviews/{pedidoId}). Média do prestador atualizada na mesma
 * transação; as regras exigem que a review exista ao final e que o contador suba 1.
 * TODO: mover para Cloud Function quando o projeto for para o plano Blaze.
 */
export async function avaliarPedido(pedido: Pedido, nota: number, comentario: string) {
  await runTransaction(db, async (tx) => {
    const prestRef = doc(db, 'users', pedido.prestadorId);
    const prest = (await tx.get(prestRef)).data() as Perfil;
    const n = prest.avaliacoes ?? 0;
    const media = ((prest.avaliacao ?? 0) * n + nota) / (n + 1);
    tx.set(doc(db, 'reviews', pedido.id), {
      tutorId: pedido.tutorId,
      tutorNome: pedido.tutorNome,
      prestadorId: pedido.prestadorId,
      nota,
      comentario,
      criadoEm: serverTimestamp(),
    });
    tx.update(prestRef, { avaliacao: Math.round(media * 100) / 100, avaliacoes: n + 1, ultimaReview: pedido.id });
    tx.update(doc(db, 'pedidos', pedido.id), { avaliado: true });
  });
  void avisarAvaliacao(pedido, nota);
}

export function watchReviews(prestadorId: string, cb: (lista: Review[]) => void) {
  const q = query(collection(db, 'reviews'), where('prestadorId', '==', prestadorId));
  return onSnapshot(q, (snap) =>
    cb(docs<Review>(snap).sort((a, b) => (b.criadoEm?.toMillis() ?? 0) - (a.criadoEm?.toMillis() ?? 0))),
    erroListener,
  );
}
