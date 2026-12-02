import { useEffect } from 'react';

import { TabsPapel } from '@/components/tabs-papel';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { sincronizarSaude, watchLembretesSaude } from '@/lib/saude';

/** Mantém as notificações locais dos lembretes de saúde iguais aos lembretes do tutor. */
function SincronizarSaude() {
  const { user } = useAuth();
  const lembretes = useWatch(watchLembretesSaude, user ? [user.uid] : null);
  useEffect(() => {
    if (lembretes) void sincronizarSaude(lembretes);
  }, [lembretes]);
  return null;
}

export default function TutorLayout() {
  return (
    <>
      <SincronizarSaude />
      <TabsPapel
        papel="tutor"
        abas={[
          { name: 'index', title: 'Início', icone: 'home-outline', iconeAtivo: 'home', header: false },
          { name: 'servicos', title: 'Serviços', icone: 'paw-outline', iconeAtivo: 'paw' },
          { name: 'pets', title: 'Meus Pets', icone: 'heart-outline', iconeAtivo: 'heart' },
          { name: 'perfil', title: 'Perfil', icone: 'person-outline', iconeAtivo: 'person', header: false },
        ]}
      />
    </>
  );
}
