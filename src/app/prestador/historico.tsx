import { CartaoPedido } from '@/components/cartao-pedido';
import { Carregando, Cartao, Subtitulo, Tela, Texto } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosPrestador, watchReviews } from '@/lib/api';
import { ativo } from '@/lib/format';
import { useWatch } from '@/lib/hooks';

export default function Historico() {
  const { user } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  const reviews = useWatch(watchReviews, user ? [user.uid] : null);
  if (!pedidos) return <Carregando />;

  const finalizados = pedidos.filter((p) => !ativo(p.status));
  const contagem = (s: string) => finalizados.filter((p) => p.status === s).length;

  return (
    <Tela>
      <Cartao>
        <Texto>
          {finalizados.length} pedidos · {contagem('concluido')} concluídos · {contagem('cancelado')} cancelados ·{' '}
          {contagem('recusado')} recusados · {contagem('expirado')} sem resposta
        </Texto>
      </Cartao>

      {reviews && reviews.length > 0 && <Subtitulo>Avaliações</Subtitulo>}
      {reviews?.map((r) => (
        <Cartao key={r.id}>
          <Texto negrito>
            {'⭐'.repeat(r.nota)} · {r.tutorNome}
          </Texto>
          {r.comentario ? <Texto>“{r.comentario}”</Texto> : null}
        </Cartao>
      ))}

      <Subtitulo>Pedidos</Subtitulo>
      {finalizados.map((p) => (
        <CartaoPedido key={p.id} pedido={p} visao="prestador" />
      ))}
    </Tela>
  );
}
