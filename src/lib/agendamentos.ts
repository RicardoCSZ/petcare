import { addDoc, collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';

import { resumoPet } from './api';
import { db, erroListener } from './firebase';
import { dataHora, ehProprio, precoServicos, textoServicosPetShop } from './format';
import { enviarPush } from './push';
import type { AgendamentoLoja, Perfil, Pet, PetShop, ServicoPetShop, StatusAgendamento } from './types';

/**
 * Agendamento direto no pet shop, quando o próprio tutor leva o pet (sem motorista):
 * agendamentosLoja/{id}. Fica confirmado na hora; a loja marca as etapas (chegou, iniciou,
 * pronto, entregue). O tutor cancela enquanto o pet não chegou. As regras conferem preço, nomes
 * dos serviços e quem muda cada etapa.
 */

export const statusAgendamentoLabel: Record<StatusAgendamento, string> = {
  agendado: 'Agendado',
  no_petshop: 'Pet na loja',
  servico_iniciado: 'Em atendimento',
  pronto_retorno: 'Pronto para buscar',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

/** Próxima etapa que a loja marca (espelho de firestore.rules, match /agendamentosLoja). */
export const PROXIMA_ETAPA_LOJA: Partial<Record<StatusAgendamento, { para: StatusAgendamento; titulo: string }>> = {
  agendado: { para: 'no_petshop', titulo: 'Pet chegou na loja' },
  no_petshop: { para: 'servico_iniciado', titulo: 'Iniciar serviço' },
  servico_iniciado: { para: 'pronto_retorno', titulo: 'Pet pronto para buscar' },
  pronto_retorno: { para: 'concluido', titulo: 'Tutor buscou o pet' },
};

export const agendamentoAtivo = (a: Pick<AgendamentoLoja, 'status'>) => a.status !== 'concluido' && a.status !== 'cancelado';
export const servicosDoAgendamento = (a: Pick<AgendamentoLoja, 'servicoPetShop' | 'servicosExtras'>): ServicoPetShop[] => [
  a.servicoPetShop,
  ...(a.servicosExtras ?? []),
];

export async function criarAgendamentoLoja(n: { tutor: Perfil; pet: Pet; loja: PetShop; servicos: ServicoPetShop[]; quando: Date; observacoes: string }) {
  const [principal, ...extras] = n.servicos;
  const valor = precoServicos(n.loja.servicos, n.servicos);
  if (!principal || valor == null) throw new Error('servicos');
  const proprios = n.servicos.filter(ehProprio);
  const ref = await addDoc(collection(db, 'agendamentosLoja'), {
    tutorId: n.tutor.id,
    tutorNome: n.tutor.nome,
    petShopId: n.loja.id,
    petShopDonoId: n.loja.donoId,
    petShopNome: n.loja.nome,
    petId: n.pet.id,
    pet: resumoPet(n.pet),
    servicoPetShop: principal,
    ...(extras.length && { servicosExtras: extras }),
    ...(proprios.length && { nomesServicos: Object.fromEntries(proprios.map((s) => [s, n.loja.nomesProprios?.[s] ?? ''])) }),
    valorPetShop: valor,
    agendadoPara: Timestamp.fromDate(n.quando),
    observacoes: n.observacoes.trim(),
    status: 'agendado',
    tempos: { agendado: serverTimestamp() },
    criadoEm: serverTimestamp(),
  });
  // Telefone do tutor para a loja ligar ou chamar no WhatsApp (só a loja e o tutor leem).
  const telefone = (await getDoc(doc(db, 'contacts', n.tutor.id)).catch(() => null))?.data()?.telefone;
  if (typeof telefone === 'string' && telefone.trim()) {
    await setDoc(doc(db, 'agendamentosLoja', ref.id, 'privado', 'contato'), { tutorId: n.tutor.id, telefone: telefone.trim().slice(0, 20) }).catch(() => {});
  }
  void enviarPush(n.loja.donoId!, {
    titulo: 'Novo agendamento na loja 🐾',
    corpo: `${n.tutor.nome.split(' ')[0]} leva ${n.pet.nome} em ${dataHora(n.quando)}: ${textoServicosPetShop(n.servicos, n.loja.nomesProprios)}.`,
    url: `/agendamento-loja/${ref.id}`,
  });
  return ref.id;
}

const lista = (q: ReturnType<typeof query>, cb: (l: AgendamentoLoja[]) => void) =>
  onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as AgendamentoLoja).sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis())),
    erroListener,
  );

export const watchAgendamentosTutor = (uid: string, cb: (l: AgendamentoLoja[]) => void) =>
  lista(query(collection(db, 'agendamentosLoja'), where('tutorId', '==', uid)), cb);

export const watchAgendamentosLoja = (uid: string, cb: (l: AgendamentoLoja[]) => void) =>
  lista(query(collection(db, 'agendamentosLoja'), where('petShopDonoId', '==', uid)), cb);

export function watchAgendamento(id: string, cb: (a: AgendamentoLoja | null) => void) {
  return onSnapshot(
    doc(db, 'agendamentosLoja', id),
    (snap) => cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as AgendamentoLoja) : null),
    () => cb(null),
  );
}

/** Muda a etapa com o horário do servidor; o tutor só cancela antes de o pet chegar. */
export async function mudarAgendamento(a: AgendamentoLoja, para: StatusAgendamento, quem: 'tutor' | 'loja') {
  await updateDoc(doc(db, 'agendamentosLoja', a.id), {
    status: para,
    [`tempos.${para}`]: serverTimestamp(),
    ...(para === 'cancelado' && { canceladoPor: quem }),
  });
  if (quem === 'tutor') {
    void enviarPush(a.petShopDonoId, {
      titulo: 'Agendamento cancelado',
      corpo: `${a.tutorNome.split(' ')[0]} cancelou ${a.pet.nome} em ${dataHora(a.agendadoPara)}.`,
      url: `/agendamento-loja/${a.id}`,
    });
  } else if (para === 'cancelado' || para === 'pronto_retorno') {
    // A loja avisa o tutor do que importa para ele: cancelou ou o pet está pronto.
    void enviarPush(a.tutorId, {
      titulo: para === 'cancelado' ? 'Agendamento cancelado pela loja' : `${a.pet.nome} está pronto 🐾`,
      corpo:
        para === 'cancelado'
          ? `${a.petShopNome} cancelou ${a.pet.nome} em ${dataHora(a.agendadoPara)}.`
          : `Pode buscar ${a.pet.nome} no ${a.petShopNome}.`,
      url: `/agendamento-loja/${a.id}`,
    });
  }
}

/** Telefone do tutor deste agendamento (null se não tem ou não pode ler). */
export async function getContatoAgendamento(id: string) {
  try {
    const t = (await getDoc(doc(db, 'agendamentosLoja', id, 'privado', 'contato'))).data()?.telefone;
    return typeof t === 'string' && t ? t : null;
  } catch {
    return null;
  }
}
