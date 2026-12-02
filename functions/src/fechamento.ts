import { FieldValue, getFirestore, type Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

/**
 * Pedido esquecido aberto: o prestador começou o serviço e não finalizou. Passadas PRAZO_HORAS do
 * fim previsto, fecha como "concluido" (marcado com fechadoAutomatico) — o tutor pode avaliar ou
 * relatar problema. Espelha mudarStatus (src/lib/api.ts): status + tempos.concluido + contador
 * "concluidos" e statsPedido do prestador, na mesma transação.
 * O app já avisa o prestador 15 min e 2 h depois do fim previsto (src/lib/lembretes.ts).
 */
const PRAZO_HORAS = 12;
const EM_ANDAMENTO = ['a_caminho', 'em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando'];
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const fimPrevisto = (agendadoPara: Timestamp, duracaoMin: number | null | undefined) =>
  agendadoPara.toMillis() + (duracaoMin ?? 60) * 60_000;

const primeiroNome = (n: unknown) => (typeof n === 'string' && n.trim() ? n.trim().split(' ')[0] : '');

export async function avisar(paraUid: string, pedidoId: string, titulo: string, corpo: string) {
  const db = getFirestore();
  const url = `/pedido/${pedidoId}`;
  try {
    await db.collection('notificacoes').add({
      paraUid,
      deUid: 'sistema',
      tipo: 'status',
      titulo: titulo.slice(0, 80),
      corpo: corpo.slice(0, 300),
      url,
      lida: false,
      pedidoId,
      criadoEm: FieldValue.serverTimestamp(),
    });
    const tokens: string[] = (await db.doc(`pushTokens/${paraUid}`).get()).get('tokens') ?? [];
    if (!tokens.length) return;
    await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(tokens.map((to) => ({ to, title: titulo, body: corpo, sound: 'default', channelId: 'default', data: { url } }))),
    });
  } catch (e) {
    logger.warn('aviso não enviado', { paraUid, pedidoId, erro: String(e) });
  }
}

export const fecharPedidosEsquecidos = onSchedule(
  { schedule: 'every 60 minutes', region: 'southamerica-east1', timeZone: 'America/Sao_Paulo', timeoutSeconds: 300 },
  async () => {
    const db = getFirestore();
    const agora = Date.now();
    const limite = PRAZO_HORAS * 3_600_000;
    const snap = await db.collection('pedidos').where('status', 'in', EM_ANDAMENTO).get();
    const vencidos = snap.docs.filter((d) => {
      const p = d.data();
      return p.agendadoPara && agora > fimPrevisto(p.agendadoPara, p.duracaoMin) + limite;
    });

    let fechados = 0;
    for (const d of vencidos) {
      try {
        const fechou = await db.runTransaction(async (tx) => {
          const atual = await tx.get(d.ref);
          const p = atual.data();
          // Releitura: o prestador pode ter finalizado entre a consulta e agora.
          if (!p || !EM_ANDAMENTO.includes(p.status)) return null;
          tx.update(d.ref, { status: 'concluido', 'tempos.concluido': FieldValue.serverTimestamp(), fechadoAutomatico: true });
          tx.update(db.doc(`users/${p.prestadorId}`), { concluidos: FieldValue.increment(1), statsPedido: `${d.id}:concluido` });
          return p;
        });
        if (!fechou) continue;
        fechados++;
        const pet = fechou.pet?.nome ?? 'seu pet';
        await Promise.all([
          avisar(fechou.tutorId, d.id, 'Serviço encerrado ✅', `O serviço com ${pet} foi encerrado automaticamente. Avalie ${primeiroNome(fechou.prestadorNome) || 'o prestador'} ou relate um problema.`),
          avisar(fechou.prestadorId, d.id, 'Serviço encerrado automaticamente', `O serviço com ${pet} não foi finalizado no app e foi encerrado. Lembre de finalizar ao terminar.`),
        ]);
      } catch (e) {
        logger.error('falha ao fechar pedido', { pedidoId: d.id, erro: String(e) });
      }
    }
    logger.info('pedidos esquecidos', { encontrados: vencidos.length, fechados });
  },
);
