import type { Ionicons } from '@expo/vector-icons';
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';
import { notificar } from './notificacoes';
import type { Pedido, StatusPedido } from './types';

/**
 * Diário de cuidados do pet sitter (como o do CareLink): pedidos/{id}/diario/{registro}.
 * - Rotina: tarefas que o tutor escolhe ao pedir (pedido.rotina). Cada uma vira um registro com id
 *   fixo tarefa_{i} — feito ou não feito (com motivo), uma vez só (as regras não deixam regravar).
 * - Registros livres: alimentação, xixi/cocô, humor, ocorrência… em ordem de horário.
 * Só o prestador escreve, e só durante a visita; o tutor acompanha ao vivo.
 */

export type TipoRegistro = 'tarefa' | 'alimentacao' | 'agua' | 'necessidades' | 'brincadeira' | 'remedio' | 'humor' | 'ocorrencia' | 'observacao';

type NomeIcone = keyof typeof Ionicons.glyphMap;

export const TIPOS_REGISTRO: { tipo: TipoRegistro; rotulo: string; icone: NomeIcone; cor: string }[] = [
  { tipo: 'alimentacao', rotulo: 'Comeu', icone: 'restaurant-outline', cor: '#EA580C' },
  { tipo: 'agua', rotulo: 'Água', icone: 'water-outline', cor: '#0284C7' },
  { tipo: 'necessidades', rotulo: 'Xixi / cocô', icone: 'leaf-outline', cor: '#65A30D' },
  { tipo: 'brincadeira', rotulo: 'Brincou', icone: 'tennisball-outline', cor: '#16A34A' },
  { tipo: 'remedio', rotulo: 'Remédio', icone: 'medkit-outline', cor: '#7C3AED' },
  { tipo: 'humor', rotulo: 'Humor', icone: 'happy-outline', cor: '#CA8A04' },
  { tipo: 'ocorrencia', rotulo: 'Ocorrência', icone: 'warning-outline', cor: '#DC2626' },
  { tipo: 'observacao', rotulo: 'Observação', icone: 'document-text-outline', cor: '#64748B' },
  // Itens da rotina (marcados pelo checklist, não pelo registro livre).
  { tipo: 'tarefa', rotulo: 'Rotina', icone: 'checkbox-outline', cor: '#0F766E' },
];

/** Tipos do registro livre. */
export const TIPOS_LIVRES = TIPOS_REGISTRO.filter((t) => t.tipo !== 'tarefa');
export const tipoRegistro = (t: TipoRegistro) => TIPOS_REGISTRO.find((x) => x.tipo === t) ?? TIPOS_REGISTRO[TIPOS_REGISTRO.length - 1];
/** Registro livre que precisa de texto. */
export const pedeTexto = (t: TipoRegistro) => t === 'ocorrencia' || t === 'observacao';

/** Sugestões para montar a rotina da visita (o tutor também escreve as suas). */
export const SUGESTOES_ROTINA = [
  'Colocar comida',
  'Trocar a água',
  'Limpar a caixa de areia',
  'Recolher xixi e cocô',
  'Dar o remédio',
  'Brincar',
  'Passeio curto',
  'Escovar o pelo',
  'Mandar foto',
];
export const ROTINA_PADRAO = ['Colocar comida', 'Trocar a água', 'Brincar'];
/** Espelho de firestore.rules (rotinaOk). */
export const MAX_ROTINA = 10;
export const MAX_TAREFA = 60;
export const MAX_NOTA = 500;

/** Status em que o prestador registra (espelho de firestore.rules). */
export const STATUS_DIARIO: StatusPedido[] = ['em_andamento'];

export interface RegistroDiario {
  id: string;
  prestadorId: string;
  tutorId: string;
  tipo: TipoRegistro;
  nota: string;
  /** Só nos itens da rotina. */
  tarefa?: string;
  status?: 'feito' | 'nao_feito';
  criadoEm?: Timestamp;
}

/** Visita única: tarefa_{i}. Hospedagem: tarefa_{dia}_{i}, a rotina se repete a cada dia (espelho de firestore.rules). */
export const idTarefa = (i: number, dia?: number | null) => (dia == null ? `tarefa_${i}` : `tarefa_${dia}_${i}`);

/** Hospedagem: rotina marcada por dia. */
export const rotinaPorDia = (p: Pick<Pedido, 'diarias'>) => !!p.diarias;

/** Início da contagem dos dias: quando o pet chegou (antes disso, o horário agendado). */
const inicioHospedagem = (p: Pick<Pedido, 'agendadoPara' | 'tempos'>) => (p.tempos.em_andamento ?? p.agendadoPara).toMillis();

/** Dia da hospedagem (0 = chegada do pet) em `agora`, entre o primeiro e o último. */
export function diaDaHospedagem(p: Pick<Pedido, 'diarias' | 'agendadoPara' | 'tempos'>, agora: number) {
  const d = Math.floor((agora - inicioHospedagem(p)) / 86_400_000);
  return Math.min(Math.max(d, 0), Math.max((p.diarias ?? 1) - 1, 0));
}

/** "Dia 2 · 04/11" */
export function rotuloDia(p: Pick<Pedido, 'agendadoPara' | 'tempos'>, dia: number) {
  const d = new Date(inicioHospedagem(p) + dia * 86_400_000);
  return `Dia ${dia + 1} · ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
}

export function watchDiario(pedidoId: string, cb: (r: RegistroDiario[]) => void) {
  return onSnapshot(
    query(collection(db, 'pedidos', pedidoId, 'diario'), orderBy('criadoEm', 'asc')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as RegistroDiario)),
    () => cb([]),
  );
}

const primeiro = (nome: string) => nome.split(' ')[0];

/** Marca um item da rotina. Não feito avisa o tutor na hora. */
export async function marcarTarefa(p: Pedido, i: number, status: 'feito' | 'nao_feito', motivo = '', dia: number | null = null) {
  const tarefa = p.rotina![i];
  await setDoc(doc(db, 'pedidos', p.id, 'diario', idTarefa(i, dia)), {
    prestadorId: p.prestadorId,
    tutorId: p.tutorId,
    tipo: 'tarefa',
    tarefa,
    status,
    nota: motivo.trim(),
    criadoEm: serverTimestamp(),
  });
  if (status === 'nao_feito') {
    void notificar(
      p.tutorId,
      'diario',
      {
        titulo: `Não feito${dia != null ? ` (dia ${dia + 1})` : ''}: ${tarefa}`,
        corpo: `${primeiro(p.prestadorNome)}${motivo.trim() ? `: ${motivo.trim()}` : ' não conseguiu fazer este item.'}`.slice(0, 180),
        url: `/diario/${p.id}`,
      },
      { pedidoId: p.id },
      { familia: true },
    );
  }
}

/** Registro livre. Ocorrência avisa o tutor na hora. */
export async function registrar(p: Pedido, tipo: Exclude<TipoRegistro, 'tarefa'>, nota: string) {
  await addDoc(collection(db, 'pedidos', p.id, 'diario'), {
    prestadorId: p.prestadorId,
    tutorId: p.tutorId,
    tipo,
    nota: nota.trim(),
    criadoEm: serverTimestamp(),
  });
  if (tipo === 'ocorrencia') {
    void notificar(
      p.tutorId,
      'diario',
      { titulo: `Ocorrência com ${p.pet.nome}`, corpo: `${primeiro(p.prestadorNome)}: ${nota.trim()}`.slice(0, 180), url: `/diario/${p.id}` },
      { pedidoId: p.id },
      { familia: true },
    );
  }
}

/** Situação de cada item da rotina: feito, não feito ou pendente. */
export function situacaoRotina(p: Pick<Pedido, 'rotina'>, registros: RegistroDiario[], dia: number | null = null) {
  const porId = new Map(registros.map((r) => [r.id, r]));
  const itens = (p.rotina ?? []).map((tarefa, i) => ({ i, tarefa, registro: porId.get(idTarefa(i, dia)) }));
  return { itens, feitos: itens.filter((x) => x.registro?.status === 'feito').length, total: itens.length };
}
