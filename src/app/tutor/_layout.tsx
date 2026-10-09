import { TabsPapel } from '@/components/tabs-papel';

export default function TutorLayout() {
  return (
    <TabsPapel
      papel="tutor"
      abas={[
        { name: 'index', title: 'Início', icone: 'home-outline', iconeAtivo: 'home', header: false },
        { name: 'servicos', title: 'Serviços', icone: 'paw-outline', iconeAtivo: 'paw' },
        { name: 'pets', title: 'Meus Pets', icone: 'heart-outline', iconeAtivo: 'heart' },
        { name: 'perfil', title: 'Perfil', icone: 'person-outline', iconeAtivo: 'person', header: false },
      ]}
    />
  );
}
