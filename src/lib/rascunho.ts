import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';

import { fimDoServico } from './agenda';
import { motivoNaoAtende } from './atendimento';
import { avisarNovaSerie } from './avisos';
import { localizarEndereco } from './geo';
import { novoSerieId, resumoSerie } from './serie';
import { criarPedido } from './api';
import { db } from './firebase';
import { ativo, brl, dataHora, diariasDe, entregaLabel, nomesPets, orcamento, textoDiarias, precoServicos, servicoLabel, servicosDoPedido, textoDuracao, textoServicosPetShop, valorComPets } from './format';
import { confirm, notify } from './notify';
import { limparModelo } from './repetir';
import type { Contato, Entrega, Pedido, Perfil, Pet, PetShop, ServicoPetShop, TipoServico } from './types';

/**
 * Pedido em montagem, compartilhado entre "Solicitar …" e "Escolher prestador".
 * Fica em memória (não na URL): endereço e observações não devem aparecer na barra do navegador.
 * Se a tela de prestadores abrir sem rascunho (ex.: recarregou a página), volta ao início.
 */
export interface Rascunho {
  tipo: TipoServico;
  petId: string;
  /** Mais pets no mesmo pedido (passeio / pet sitter). */
  outrosPetIds?: string[];
  quando: Date;
  /** Passeio recorrente: todas as datas (a primeira é `quando`). */
  datas?: Date[];
  duracaoMin: number | null;
  endereco: string;
  observacoes: string;
  petShopId?: string;
  servicoPetShop?: ServicoPetShop;
  servicosExtras?: ServicoPetShop[];
  /** Pet sitter: rotina da visita. */
  rotina?: string[];
  /** Hospedagem: quem leva o pet (o endereço só é pedido quando o cuidador busca). */
  entrega?: Entrega;
  /** Pedido recusado/expirado que este substitui (outro prestador, mesmos dados). */
  substituiDe?: string;
  /** "Repetir pedido": prestador do pedido original, destacado na escolha. */
  prestadorPreferido?: { id: string; nome: string };
}

let atual: Rascunho | null = null;

export const definirRascunho = (r: Rascunho) => {
  atual = r;
};
export const lerRascunho = () => atual;
export const limparRascunho = () => {
  atual = null;
};

// ---------- Envio ----------

/** Preço que este prestador cobra pelo rascunho atual (null = não atende essa variação). */
export function precoDo(prestador: Perfil, r: Rascunho) {
  const base = orcamento(prestador.precos, r.tipo, r.duracaoMin)?.valor;
  const vezes = r.tipo === 'petsitter' ? diariasDe(r.duracaoMin) : 1;
  return base == null ? null : valorComPets(base, prestador.precos, r.outrosPetIds?.length ?? 0, vezes);
}

/**
 * Confirma com o tutor e cria o pedido para o prestador escolhido.
 * Devolve o id do pedido, ou null se o tutor desistiu.
 */
/** Pedido em aberto do tutor com algum destes pets que se sobrepõe a alguma das datas. */
async function pedidoNoMesmoHorario(tutorId: string, petIds: string[], datas: Date[], duracaoMin: number | null) {
  const snap = await getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', tutorId))).catch(() => null);
  for (const d of snap?.docs ?? []) {
    const p = { id: d.id, ...d.data() } as Pedido;
    if (!ativo(p.status)) continue;
    const petsDele = [p.petId, ...(p.outrosPetIds ?? [])];
    const emComum = petIds.find((id) => petsDele.includes(id));
    if (!emComum) continue;
    const ini = p.agendadoPara.toMillis();
    const fim = fimDoServico(p.agendadoPara.toDate(), p.duracaoMin).getTime();
    const bate = datas.some((q) => q.getTime() < fim && fimDoServico(q, duracaoMin).getTime() > ini);
    if (bate) return { pedido: p, pet: emComum === p.petId ? p.pet.nome : (p.outrosPets?.[p.outrosPetIds!.indexOf(emComum)]?.nome ?? p.pet.nome) };
  }
  return null;
}

export async function enviarRascunho(tutor: Perfil, contato: Contato | null, prestador: Perfil): Promise<string | null> {
  const r = atual;
  if (!r) throw new Error('sem rascunho');
  const valor = precoDo(prestador, r);
  if (valor == null) throw new Error('prestador sem preço');

  const [petSnap, shopSnap] = await Promise.all([
    getDoc(doc(db, 'pets', r.petId)),
    r.petShopId ? getDoc(doc(db, 'petShops', r.petShopId)) : Promise.resolve(null),
  ]);
  const pet = { id: petSnap.id, ...petSnap.data() } as Pet;
  const outrosSnaps = await Promise.all((r.outrosPetIds ?? []).map((pid) => getDoc(doc(db, 'pets', pid))));
  const outrosPets = outrosSnaps.filter((s) => s.exists()).map((s) => ({ id: s.id, ...s.data() }) as Pet);
  const naoAtende = [pet, ...outrosPets].map((x) => motivoNaoAtende(prestador, x)).find(Boolean);
  if (naoAtende) {
    notify(prestador.nome.split(' ')[0], `${naoAtende}. Escolha outro prestador.`);
    return null;
  }
  const petShop = shopSnap?.exists() ? ({ id: shopSnap.id, ...shopSnap.data() } as PetShop) : null;

  const datas = r.datas ?? [r.quando];
  // O mesmo pet não pode estar em dois serviços ao mesmo tempo (ex.: o mesmo agendamento feito duas vezes).
  const choque = await pedidoNoMesmoHorario(tutor.id, [pet.id, ...outrosPets.map((x) => x.id)], datas, r.duracaoMin);
  if (choque) {
    notify(
      'Horário já reservado',
      `${choque.pet} já tem ${servicoLabel[choque.pedido.tipo].titulo.toLowerCase()} em ${dataHora(choque.pedido.agendadoPara)}. Cancele esse pedido ou escolha outro horário.`,
    );
    return null;
  }
  const serie = datas.length > 1;
  const ok = await confirm(
    serie ? 'Confirmar passeios' : 'Confirmar pedido',
    (serie ? `${resumoSerie(datas)}.\n${brl(valor)} por passeio, total ${brl(valor * datas.length)}. ` : '') +
      `${servicoLabel[r.tipo].titulo}${r.tipo === 'passeio' && r.duracaoMin ? ` de ${textoDuracao(r.duracaoMin)}` : ''}${
        r.tipo === 'petsitter' ? ` de ${textoDiarias(diariasDe(r.duracaoMin))} (${entregaLabel[r.entrega ?? 'cuidador'].toLowerCase()})` : ''
      } para ${nomesPets({ pet, outrosPets })} com ${prestador.nome}: ${brl(valor)}` +
      `, pagos direto ao prestador.` +
      (petShop && r.servicoPetShop
        ? `\nNo pet shop (pago no local): ${textoServicosPetShop(servicosDoPedido(r), petShop.nomesProprios)}, ${brl(precoServicos(petShop.servicos, servicosDoPedido(r)) ?? 0)}.`
        : '') +
      (r.tipo === 'petsitter' && r.entrega === 'tutor'
        ? '\n\nO endereço do cuidador é liberado para você depois que ele aceitar.'
        : '\n\nSeu endereço só é liberado depois que o prestador aceitar. Seu telefone não é mostrado.'),
    serie ? `Enviar ${datas.length} pedidos` : 'Enviar pedido',
  );
  if (!ok) return null;

  const base = {
    tipo: r.tipo,
    tutor,
    contato: contato ?? {},
    prestador,
    pet,
    outrosPets,
    duracaoMin: r.duracaoMin,
    petShop,
    servicoPetShop: r.servicoPetShop ?? null,
    servicosExtras: r.servicosExtras,
    rotina: r.rotina,
    entrega: r.entrega,
    substituiDe: r.substituiDe,
    endereco: r.endereco,
    observacoes: r.observacoes,
  };
  let id: string;
  if (!serie) {
    id = await criarPedido({ ...base, agendadoPara: r.quando });
  } else {
    // Um pedido por data, em sequência; endereço localizado uma vez só (limite do mapa gratuito).
    const serieId = novoSerieId();
    const geo = await localizarEndereco(r.endereco, [tutor.bairro, tutor.cidade].filter(Boolean).join(', '));
    const ids: string[] = [];
    for (const d of datas) {
      try {
        ids.push(await criarPedido({ ...base, agendadoPara: d, serieId, geo, avisar: false }));
      } catch {
        // segue: o horário pode ter sido ocupado no meio do caminho
      }
    }
    if (!ids.length) throw new Error('nenhum pedido criado');
    if (ids.length < datas.length) notify('Atenção', `${ids.length} de ${datas.length} passeios enviados. Os outros horários não estavam mais livres.`);
    void avisarNovaSerie(prestador.id, tutor.nome, pet.nome, ids.length, ids[0]);
    id = ids[0];
  }
  atual = null;
  limparModelo();
  return id;
}
