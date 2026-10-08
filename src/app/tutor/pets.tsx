import { router } from 'expo-router';

import { CartaoPet } from '@/components/cartao-pet';
import { Botao, Tela, Texto } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchMeusPets } from '@/lib/api';
import { useWatch } from '@/lib/hooks';

export default function Pets() {
  const { user } = useAuth();
  const pets = useWatch(watchMeusPets, user ? [user.uid] : null);
  return (
    <Tela>
      {pets?.length === 0 && <Texto suave>Nenhum pet cadastrado ainda.</Texto>}
      {pets?.map((pet) => (
        <CartaoPet key={pet.id} pet={pet} />
      ))}
      <Botao titulo="+ Cadastrar pet" onPress={() => router.push('/pet/novo')} />
    </Tela>
  );
}
