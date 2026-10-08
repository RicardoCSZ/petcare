import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { salvarPerfil } from '@/lib/api';
import { confirm } from '@/lib/notify';

import { SeletorFoto } from './seletor-foto';
import { Cartao, Nota, Selo, Tela, Texto, cores, type NomeIcone } from './ui';

function Item({ icone, titulo, rota, onPress, cor = cores.texto }: { icone: NomeIcone; titulo: string; rota?: Href; onPress?: () => void; cor?: string }) {
  return (
    <Pressable
      onPress={onPress ?? (() => rota && router.push(rota))}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icone} size={22} color={cor === cores.texto ? cores.primaria : cor} />
      <Text style={{ flex: 1, fontSize: 16, color: cor, fontWeight: '500' }}>{titulo}</Text>
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}

/** Aba Perfil (tutor e prestador). */
export function MenuPerfil() {
  const { user, perfil, isAdmin, logout } = useAuth();
  if (!perfil || !user) return null;
  const prestador = perfil.papel === 'prestador';

  async function sair() {
    if (await confirm('Sair', 'Deseja sair da sua conta?', 'Sair')) {
      await logout();
      router.replace('/boas-vindas');
    }
  }

  return (
    <Tela>
      <Cartao style={{ alignItems: 'center', gap: 8, paddingVertical: 20 }}>
        <SeletorFoto foto={perfil.foto} nome={perfil.nome} titulo="Foto de perfil" tamanho={96} onChange={(foto) => salvarPerfil(user.uid, { foto })} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{perfil.nome}</Text>
          {perfil.verificado && <Ionicons name="shield-checkmark" size={18} color={cores.primaria} />}
        </View>
        <Texto suave>
          {prestador ? 'Prestador' : 'Tutor'} · {[perfil.bairro, perfil.cidade].filter(Boolean).join(', ')}
        </Texto>
        {prestador && <Nota nota={perfil.avaliacao} total={perfil.avaliacoes ?? 0} />}
        {prestador && !perfil.verificado && <Selo texto="Verificação pendente" cor={cores.aviso} fundo={cores.avisoClaro} icone="alert-circle" />}
      </Cartao>

      <Cartao style={{ paddingVertical: 4, gap: 0 }}>
        <Item icone="person-outline" titulo="Meus dados" rota="/meus-dados" />
        {prestador && <Item icone="shield-checkmark-outline" titulo="Documentos e verificação" rota="/documentos" />}
        {prestador && <Item icone="eye-outline" titulo="Ver meu perfil público" rota={`/prestador-perfil/${user.uid}`} />}
        {prestador && <Item icone="star-outline" titulo="Minhas avaliações" rota={`/avaliacoes/${user.uid}`} />}
        {!prestador && <Item icone="paw-outline" titulo="Meus serviços" rota="/tutor/servicos" />}
        {!prestador && <Item icone="heart-outline" titulo="Meus favoritos" rota="/favoritos" />}
        {isAdmin && <Item icone="folder-open-outline" titulo="Analisar documentos (admin)" rota="/admin" />}
        {isAdmin && <Item icone="flag-outline" titulo="Problemas relatados (admin)" rota="/admin-problemas" />}
      </Cartao>

      <Cartao style={{ paddingVertical: 4, gap: 0 }}>
        <Item icone="document-lock-outline" titulo="Termos e privacidade" rota="/termos" />
        <Item icone="log-out-outline" titulo="Sair" onPress={sair} cor={cores.perigo} />
        <Item icone="trash-outline" titulo="Excluir conta" rota="/excluir-conta" cor={cores.perigo} />
      </Cartao>
    </Tela>
  );
}
