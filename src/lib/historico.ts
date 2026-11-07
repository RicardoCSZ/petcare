import { collection, getDocs, orderBy, query } from 'firebase/firestore';

import { db } from './firebase';
import type { RegistroDiario, TipoRegistro } from './diario';
import type { Pedido } from './types';

/**
 * Histórico do pet (como o prontuário do CareLink): tudo o que os cuidadores marcaram no diário,
 * de todos os pedidos e datas, mais os serviços concluídos. Lido de uma vez (não ao vivo) pelo
 * tutor e pelos co-tutores, que as regras já deixam ler os pedidos e os diários.
 */

export type TipoEntrada = TipoRegistro | 'servico';

export interface EntradaHistorico {
  id: string;
  em: Date;
  tipo: TipoEntrada;
  /** Item da rotina, ou o título do serviço. */
  titulo?: string;
  nota: string;
  status?: 'feito' | 'nao_feito';
  pedido: Pedido;
}

/** Pedidos mais antigos que isso não entram (cada um custa uma leitura do diário). */
const MAX_PEDIDOS = 60;

export const doPet = (p: Pedido, petId: string) => p.petId === petId || !!p.outrosPetIds?.includes(petId);

/** Serviços concluídos e o diário de cada hospedagem do pet, do mais novo para o mais antigo. */
export async function carregarHistorico(petId: string, pedidos: Pedido[]): Promise<EntradaHistorico[]> {
  const doPetAqui = pedidos
    .filter((p) => doPet(p, petId) && (p.status === 'concluido' || p.status === 'em_andamento' || !!p.tempos.em_andamento))
    .sort((a, z) => z.agendadoPara.toMillis() - a.agendadoPara.toMillis())
    .slice(0, MAX_PEDIDOS);

  const servicos: EntradaHistorico[] = doPetAqui
    .filter((p) => p.status === 'concluido')
    .map((p) => ({ id: `servico_${p.id}`, em: (p.tempos.concluido ?? p.agendadoPara).toDate(), tipo: 'servico', nota: '', pedido: p }));

  // Só a hospedagem tem diário (registros feitos durante o serviço).
  const diarios = await Promise.all(
    doPetAqui
      .filter((p) => p.tipo === 'petsitter')
      .map(async (p) => {
        const snap = await getDocs(query(collection(db, 'pedidos', p.id, 'diario'), orderBy('criadoEm', 'asc'))).catch(() => null);
        return (snap?.docs ?? []).map((d) => {
          const r = { id: d.id, ...d.data() } as RegistroDiario;
          return {
            id: `${p.id}_${r.id}`,
            em: r.criadoEm?.toDate() ?? p.agendadoPara.toDate(),
            tipo: r.tipo,
            titulo: r.tarefa,
            nota: r.nota,
            status: r.status,
            pedido: p,
          } satisfies EntradaHistorico;
        });
      }),
  );

  return [...servicos, ...diarios.flat()].sort((a, z) => z.em.getTime() - a.em.getTime());
}

/** Agrupa por dia (já ordenado do mais novo para o mais antigo). */
export function porDia(entradas: EntradaHistorico[]) {
  const grupos: { dia: string; entradas: EntradaHistorico[] }[] = [];
  for (const e of entradas) {
    const dia = e.em.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.entradas.push(e);
    else grupos.push({ dia, entradas: [e] });
  }
  return grupos;
}

/** Números do período: serviços, rotina cumprida, remédios dados e ocorrências. */
export function resumo(entradas: EntradaHistorico[]) {
  const tarefas = entradas.filter((e) => e.tipo === 'tarefa');
  const feitas = tarefas.filter((e) => e.status === 'feito').length;
  return {
    servicos: entradas.filter((e) => e.tipo === 'servico').length,
    rotina: tarefas.length ? Math.round((feitas / tarefas.length) * 100) : null,
    naoFeitas: tarefas.length - feitas,
    remedios: entradas.filter((e) => e.tipo === 'remedio').length,
    ocorrencias: entradas.filter((e) => e.tipo === 'ocorrencia').length,
  };
}
