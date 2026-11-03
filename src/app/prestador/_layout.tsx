import { useEffect } from 'react';

import { TabsPapel } from '@/components/tabs-papel';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosPrestador } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import { sincronizarLembretes } from '@/lib/lembretes';

export default function PrestadorLayout() {
  const { user } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  // Lembrete no celular 1 h antes de cada serviço aceito (refeito a cada mudança nos pedidos).
  useEffect(() => {
    if (pedidos) void sincronizarLembretes(pedidos);
  }, [pedidos]);

  return (
    <TabsPapel
      papel="prestador"
      abas={[
        { name: 'index', title: 'Pedidos', icone: 'file-tray-outline', iconeAtivo: 'file-tray', header: false },
        { name: 'agenda', title: 'Agenda', icone: 'calendar-outline', iconeAtivo: 'calendar' },
        { name: 'historico', title: 'Histórico', icone: 'time-outline', iconeAtivo: 'time' },
        { name: 'perfil', title: 'Perfil', icone: 'person-outline', iconeAtivo: 'person', header: false },
      ]}
    />
  );
}
