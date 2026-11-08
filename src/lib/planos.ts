import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import type { Papel } from './types';

/**
 * Planos pagos (como o Pro e a Família+ do CareLink), ainda sem cobrança no app: a pessoa vê os
 * benefícios e entra na lista de interesse do plano que pegaria (interessePlanos/{uid}); o admin
 * mede a procura antes de ligar a assinatura. Nada do que é grátis hoje deixa de ser.
 */
export type IdPlano = 'pro_mensal' | 'pro_anual' | 'plus_mensal' | 'plus_anual';

export interface OpcaoPlano {
  id: IdPlano;
  titulo: string;
  preco: string;
  por: string;
  nota: string;
  etiqueta?: string;
}

export interface InfoPlano {
  nome: string;
  chamada: string;
  cor: string;
  fundo: string;
  beneficios: { icone: string; titulo: string; texto: string }[];
  opcoes: OpcaoPlano[];
}

export const PLANOS: Record<'prestador' | 'tutor', InfoPlano> = {
  prestador: {
    nome: 'PetCare Pro',
    chamada: 'Para quem vive de cuidar de pets e quer mais pedidos.',
    cor: '#8B5A2B',
    fundo: '#F5ECE2',
    beneficios: [
      { icone: 'sparkles', titulo: 'Destaque todo mês', texto: 'Aparece primeiro na busca da sua região, sem precisar de indicações.' },
      { icone: 'ribbon', titulo: 'Selo Pro no perfil', texto: 'Tutores veem que você leva o trabalho a sério.' },
      { icone: 'cash', titulo: 'Taxa menor', texto: 'O app fica com 12% em vez de 15% de cada serviço.' },
      { icone: 'stats-chart', titulo: 'Painel completo', texto: 'Visitas ao perfil e comparação com prestadores da sua cidade.' },
      { icone: 'headset', titulo: 'Suporte prioritário', texto: 'Seus chamados são respondidos primeiro.' },
    ],
    opcoes: [
      { id: 'pro_mensal', titulo: 'Mensal', preco: 'R$ 29,90', por: '/mês', nota: 'Preço de lançamento. Cancele quando quiser.', etiqueta: 'Lançamento' },
      { id: 'pro_anual', titulo: 'Anual', preco: 'R$ 299,90', por: '/ano', nota: 'Sai por R$ 24,99 ao mês.', etiqueta: '-16%' },
    ],
  },
  tutor: {
    nome: 'PetCare Plus',
    chamada: 'Para quem quer ainda mais tranquilidade com o pet.',
    cor: '#7C4DDB',
    fundo: '#F0EAFC',
    beneficios: [
      { icone: 'pricetag', titulo: '5% de desconto', texto: 'Em todos os passeios, hospedagens e transportes.' },
      { icone: 'notifications', titulo: 'Lembretes de saúde', texto: 'Aviso de vacina vencendo e horário de remédio.' },
      { icone: 'people', titulo: 'Família maior', texto: 'Até 10 co-tutores acompanhando os pets (hoje são 5).' },
      { icone: 'document-text', titulo: 'Relatório automático', texto: 'O relatório do mês chega sozinho no seu e-mail.' },
      { icone: 'headset', titulo: 'Suporte prioritário', texto: 'Seus chamados são respondidos primeiro.' },
    ],
    opcoes: [
      { id: 'plus_mensal', titulo: 'Mensal', preco: 'R$ 9,90', por: '/mês', nota: 'Preço de lançamento. Cancele quando quiser.', etiqueta: 'Lançamento' },
      { id: 'plus_anual', titulo: 'Anual', preco: 'R$ 89,90', por: '/ano', nota: 'Sai por R$ 7,49 ao mês.', etiqueta: '-24%' },
    ],
  },
};

export const planoDoPapel = (papel?: Papel) => (papel === 'prestador' ? PLANOS.prestador : papel === 'tutor' ? PLANOS.tutor : null);

export interface Interesse {
  id: string;
  plano: IdPlano;
  criadoEm?: Timestamp;
}

export function watchMeuInteresse(uid: string, cb: (i: Interesse | null) => void) {
  return onSnapshot(
    doc(db, 'interessePlanos', uid),
    (snap) => cb(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Interesse, 'id'>) } : null),
    () => cb(null),
  );
}

export const entrarNaLista = (uid: string, plano: IdPlano) => setDoc(doc(db, 'interessePlanos', uid), { plano, criadoEm: serverTimestamp() });
export const sairDaLista = (uid: string) => deleteDoc(doc(db, 'interessePlanos', uid));

/** Admin: toda a lista, para contar a procura por plano. */
export function watchInteresses(cb: (lista: Interesse[]) => void) {
  return onSnapshot(
    collection(db, 'interessePlanos'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Interesse, 'id'>) }))),
    () => cb([]),
  );
}
