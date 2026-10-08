import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { BotaoFavorito } from '@/components/botao-favorito';
import { Avatar, Botao, Carregando, Cartao, Nota, Tela, Texto, cores } from '@/components/ui';
import { SelosServicos } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { resumoAgenda } from '@/lib/agenda';
import { watchPerfil } from '@/lib/api';
import { watchFavoritos } from '@/lib/favoritos';
import { useWatch } from '@/lib/hooks';
import { limparModelo } from '@/lib/repetir';

function CartaoFavorito({ id }: { id: string }) {
  const p = useWatch(watchPerfil, [id]);
  if (p === undefined) return null;
  if (!p) return null; // prestador excluiu a conta
  const servico = p.servicos?.[0];
  return (
    <Cartao onPress={() => router.push(`/prestador-perfil/${p.id}`)} style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar foto={p.foto} nome={p.nome} tamanho={56} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }}>{p.nome}</Text>
            {p.verificado && <Ionicons name="shield-checkmark" size={15} color={cores.primaria} />}
          </View>
          <Nota nota={p.avaliacao} total={p.aceitos ?? 0} rotulo="serviços" />
          <Texto suave tamanho={12}>
            {resumoAgenda(p.agenda)}
          </Texto>
        </View>
        <BotaoFavorito prestadorId={p.id} />
      </View>
      <SelosServicos servicos={p.servicos ?? []} />
      {servico && (
        <Botao
          titulo="Pedir de novo"
          variante="secundario"
          onPress={() => {
            limparModelo();
            router.push(servico === 'transporte' ? '/solicitar/petshop' : servico === 'petsitter' ? '/solicitar/petsitter' : '/solicitar/passeio');
          }}
        />
      )}
    </Cartao>
  );
}

/** Prestadores favoritos do tutor. */
export default function Favoritos() {
  const { user } = useAuth();
  const ids = useWatch(watchFavoritos, user ? [user.uid] : null);
  if (!ids) return <Carregando />;

  return (
    <Tela>
      {ids.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 48 }}>
          <Ionicons name="heart-outline" size={56} color={cores.borda} />
          <Texto suave centro>
            Nenhum favorito ainda.{'\n'}Toque no ❤ de um prestador para guardar aqui.
          </Texto>
        </View>
      ) : (
        [...ids].reverse().map((id) => <CartaoFavorito key={id} id={id} />)
      )}
    </Tela>
  );
}
