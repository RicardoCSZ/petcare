import { doc, getDoc } from 'firebase/firestore';

import { motivoNaoAtende } from './atendimento';
import { avisarNovaSerie } from './avisos';
import { localizarEndereco } from './geo';
import { novoSerieId, resumoSerie } from './serie';
import { criarPedido } from './api';
import { db } from './firebase';
import { brl, diariasDe, dividirValor, entregaLabel, nomesPets, orcamento, textoDiarias, precoServicos, servicoLabel, servicosDoPedido, textoDuracao, textoServicosPetShop, valorComPets } from './format';
import { confirm, notify } from './notify';
import { limparModelo } from './repetir';
import type { Contato, Entrega, Perfil, Pet, PetShop, ServicoPetShop, TipoServico } from './types';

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
  const { prestador: repasse, app } = dividirValor(valor);

  const datas = r.datas ?? [r.quando];
  const serie = datas.length > 1;
  const ok = await confirm(
    serie ? 'Confirmar passeios' : 'Confirmar pedido',
    (serie ? `${resumoSerie(datas)}.\n${brl(valor)} por passeio, total ${brl(valor * datas.length)}. ` : '') +
      `${servicoLabel[r.tipo].titulo}${r.tipo === 'passeio' && r.duracaoMin ? ` de ${textoDuracao(r.duracaoMin)}` : ''}${
        r.tipo === 'petsitter' ? ` de ${textoDiarias(diariasDe(r.duracaoMin))} (${entregaLabel[r.entrega ?? 'cuidador'].toLowerCase()})` : ''
      } para ${nomesPets({ pet, outrosPets })} com ${prestador.nome}: ${brl(valor)}` +
      ` (prestador recebe ${brl(repasse)}, taxa do app ${brl(app)}).` +
      (petShop && r.servicoPetShop
        ? `\nNo pet shop (pago no local): ${textoServicosPetShop(servicosDoPedido(r))}, ${brl(precoServicos(petShop.servicos, servicosDoPedido(r)) ?? 0)}.`
        : '') +
      (r.tipo === 'petsitter' && r.entrega === 'tutor'
        ? '\n\nO endereço do cuidador é liberado para você depois que ele aceitar.'
        : '\n\nSeu endereço e telefone só são liberados depois que o prestador aceitar.'),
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
