import { TabsPapel } from '@/components/tabs-papel';

export default function PrestadorLayout() {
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
