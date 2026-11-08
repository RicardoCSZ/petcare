import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';

import { db } from './firebase';
import type { Papel } from './types';

/**
 * Respostas rápidas do chat, escritas por cada usuário (como no CareLink): respostasRapidas/{uid} = { itens }.
 * Sem nada salvo, valem as padrão do papel. Os marcadores são trocados pelos dados da conversa:
 * {nome}, {pet}, {data}, {horario}. Espelho de firestore.rules (MAX_RESPOSTAS, MAX_TAMANHO).
 */
export const MAX_RESPOSTAS = 12;
export const MAX_TAMANHO = 300;

export const MARCADORES: { chave: string; rotulo: string }[] = [
  { chave: '{nome}', rotulo: 'nome da pessoa' },
  { chave: '{pet}', rotulo: 'nome do pet' },
  { chave: '{data}', rotulo: 'dia do serviço' },
  { chave: '{horario}', rotulo: 'horário' },
];

export const PADRAO_PRESTADOR = [
  'Olá, {nome}! Tudo certo para {data} às {horario}.',
  'Estou a caminho para buscar {pet} 🚶',
  'Cheguei!',
  'Correu tudo bem com {pet} 🐾',
  'Pode me contar a rotina de {pet}? Comida, remédios e manias.',
];

export const PADRAO_TUTOR = ['Olá, {nome}! Tudo certo para o horário?', '{pet} é bem tranquilo 🐶', 'Pode me mandar uma foto de {pet}?', 'Obrigado! 💛'];

export const padraoDo = (papel?: Papel) => (papel === 'prestador' ? PADRAO_PRESTADOR : PADRAO_TUTOR);

const ref = (uid: string) => doc(db, 'respostasRapidas', uid);

/** As respostas do usuário; null enquanto não salvou nenhuma (usa as padrão). */
export function watchRespostas(uid: string, cb: (itens: string[] | null) => void) {
  return onSnapshot(
    ref(uid),
    (snap) => {
      const itens = snap.data()?.itens as string[] | undefined;
      cb(itens ?? null);
    },
    () => cb(null),
  );
}

export const salvarRespostas = (uid: string, itens: string[]) =>
  setDoc(ref(uid), {
    itens: itens
      .map((s) => s.trim().slice(0, MAX_TAMANHO))
      .filter(Boolean)
      .slice(0, MAX_RESPOSTAS),
    atualizadoEm: serverTimestamp(),
  });

/** Troca os marcadores; o que faltar vira uma expressão neutra. */
export function preencher(texto: string, dados: { nome?: string; pet?: string; data?: string; horario?: string }) {
  return texto
    .replaceAll('{nome}', dados.nome || '')
    .replaceAll('{pet}', dados.pet || 'seu pet')
    .replaceAll('{data}', dados.data || 'o dia combinado')
    .replaceAll('{horario}', dados.horario || 'o horário combinado')
    .replace(/\s+([,!.?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
