import { useState } from 'react';

import { CartaoPedido } from '@/components/cartao-pedido';
import { Abas, Carregando, Tela, Texto } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosTutor } from '@/lib/api';
import { ativo } from '@/lib/format';
import { useWatch } from '@/lib/hooks';

/** Tela 13 — Meus serviços (em andamento / histórico). */
export default function ServicosTutor() {
  const { user } = useAuth();
  const pedidos = useWatch(watchPedidosTutor, user ? [user.uid] : null);
  const [aba, setAba] = useState<'andamento' | 'historico'>('andamento');
  if (!pedidos) return <Carregando />;

  const lista = pedidos.filter((p) => (aba === 'andamento' ? ativo(p.status) : !ativo(p.status)));
  return (
    <Tela>
      <Abas
        valor={aba}
        onChange={setAba}
        opcoes={[
          { valor: 'andamento', rotulo: 'Em andamento' },
          { valor: 'historico', rotulo: 'Histórico' },
        ]}
      />
      {lista.length === 0 && (
        <Texto suave centro>
          {aba === 'andamento' ? 'Nenhum serviço em andamento.' : 'Nenhum serviço no histórico ainda.'}
        </Texto>
      )}
      {lista.map((p) => (
        <CartaoPedido key={p.id} pedido={p} visao="tutor" />
      ))}
    </Tela>
  );
}
