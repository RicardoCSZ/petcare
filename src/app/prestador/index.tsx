import { router } from 'expo-router';

import { CartaoPedido } from '@/components/cartao-pedido';
import { Carregando, Cartao, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosPrestador } from '@/lib/api';
import { ativo, brl, dividirValor } from '@/lib/format';
import { useWatch } from '@/lib/hooks';

export default function PedidosPrestador() {
  const { user, perfil } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  if (!pedidos) return <Carregando />;

  const novos = pedidos.filter((p) => p.status === 'aguardando');
  const andamento = pedidos.filter((p) => p.status !== 'aguardando' && ativo(p.status));
  const ganhos = pedidos
    .filter((p) => p.status === 'concluido')
    .reduce((soma, p) => soma + dividirValor(p.valor).prestador, 0);

  return (
    <Tela>
      {!perfil?.agenda && (
        <Cartao onPress={() => router.push('/prestador/agenda')} style={{ backgroundColor: cores.avisoClaro, borderColor: cores.avisoClaro }}>
          <Texto negrito>Configure sua agenda</Texto>
          <Texto suave tamanho={13}>
            Sem dias e horários de atendimento, você não aparece como disponível para os tutores. Toque para configurar.
          </Texto>
        </Cartao>
      )}
      <Cartao>
        <Texto suave>Seus ganhos (concluídos)</Texto>
        <Subtitulo>{brl(ganhos)}</Subtitulo>
      </Cartao>

      <Subtitulo>Novas solicitações ({novos.length})</Subtitulo>
      {novos.length === 0 && <Texto suave>Nenhuma solicitação nova.</Texto>}
      {novos.map((p) => (
        <CartaoPedido key={p.id} pedido={p} visao="prestador" />
      ))}

      <Subtitulo>Em andamento ({andamento.length})</Subtitulo>
      {andamento.length === 0 && <Texto suave>Nada em andamento.</Texto>}
      {andamento.map((p) => (
        <CartaoPedido key={p.id} pedido={p} visao="prestador" />
      ))}
    </Tela>
  );
}
