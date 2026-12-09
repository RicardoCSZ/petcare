import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';

import { Atalho } from '@/components/loja-ui';
import { Carregando, Subtitulo, Tela, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { watchMinhaLoja } from '@/lib/lojas';
import { confirm } from '@/lib/notify';

/** Pet shop — Conta: avisos, ajuda, configurações e sair. */
export default function ContaLoja() {
  const { user, perfil, loading, logout } = useAuth();
  const loja = useWatch(watchMinhaLoja, user ? [user.uid] : null);

  if (loading || (user && loja === undefined)) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop') return <Redirect href="/" />;

  async function sair() {
    if (!(await confirm('Sair', 'Deseja sair da sua conta?', 'Sair'))) return;
    await logout();
    router.replace('/login');
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 16 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="storefront" size={26} color={cores.azul} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
            {loja?.nome ?? perfil?.nome}
          </Text>
          <Text style={{ fontSize: 13, color: cores.textoSuave }} numberOfLines={1}>
            {user.email}
          </Text>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Subtitulo>Geral</Subtitulo>
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          <Atalho primeiro icone="notifications-outline" texto="Notificações" onPress={() => router.push('/notificacoes')} />
          <Atalho icone="settings-outline" texto="Configurações" onPress={() => router.push('/configuracoes')} />
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Subtitulo>Ajuda</Subtitulo>
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          <Atalho primeiro icone="help-buoy-outline" texto="Fale com a gente" onPress={() => router.push('/suporte')} />
          <Atalho icone="book-outline" texto="Central de ajuda" onPress={() => router.push('/ajuda')} />
          <Atalho icone="document-lock-outline" texto="Termos e privacidade" onPress={() => router.push('/termos')} />
        </View>
      </View>

      <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
        <Atalho primeiro icone="log-out-outline" texto="Sair" cor={cores.perigo} onPress={sair} />
      </View>
    </Tela>
  );
}
