import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Cartao, Carregando, Erro, Link, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { authErrorMessage } from '@/lib/authErrors';
import { confirmarIdentidade, entrouComSenha, excluirConta, pedidosAtivos } from '@/lib/conta';
import { dataHora, statusLabel } from '@/lib/format';
import { confirm } from '@/lib/notify';
import type { Pedido } from '@/lib/types';

const APAGADO = ['Perfil, foto e login', 'Pets cadastrados', 'Telefone e endereço', 'Favoritos', 'Documentos de verificação', 'Aparelhos cadastrados para notificações'];
const MANTIDO = [
  'Pedidos já feitos e mensagens trocadas ficam no histórico da outra pessoa, com o seu nome',
  'Suas avaliações continuam valendo, como de "Usuário removido"',
];

/** Excluir conta (a Google Play exige a opção dentro do app). */
export default function ExcluirConta() {
  const { user } = useAuth();
  const [ativos, setAtivos] = useState<Pedido[] | null>(null);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    if (user) pedidosAtivos(user.uid).then(setAtivos, () => setAtivos([]));
  }, [user]);

  if (!user || ativos === null) return <Carregando />;
  const comSenha = entrouComSenha(user);

  async function excluir() {
    if (!user) return;
    setErro('');
    if (comSenha && !senha) return setErro('Digite sua senha para confirmar.');
    if (!(await confirm('Excluir conta', 'Esta ação não pode ser desfeita. Excluir sua conta agora?', 'Excluir'))) return;
    setExcluindo(true);
    try {
      if (!(await confirmarIdentidade(user, senha))) return; // cancelou a escolha da conta Google
      await excluirConta(user);
      router.replace('/'); // a abertura espera a conta sair e leva ao login
    } catch (e) {
      if ((e as { code?: string }).code === 'conta/pedidos-ativos') {
        setAtivos(await pedidosAtivos(user.uid));
        setErro('Você tem pedidos em andamento.');
      } else {
        const code = (e as { code?: string }).code;
        setErro(code === 'auth/invalid-credential' || code === 'auth/wrong-password' ? 'Senha incorreta.' : authErrorMessage(e));
      }
    } finally {
      setExcluindo(false);
    }
  }

  const lista = (itens: string[], icone: 'trash-outline' | 'archive-outline', cor: string) =>
    itens.map((t) => (
      <View key={t} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Ionicons name={icone} size={18} color={cor} style={{ marginTop: 1 }} />
        <Text style={{ flex: 1, color: cores.texto, lineHeight: 20 }}>{t}</Text>
      </View>
    ));

  return (
    <Tela>
      <Texto>Ao excluir a conta, você perde o acesso ao Petrilha e seus dados são apagados.</Texto>

      <Cartao style={{ gap: 10 }}>
        <Texto negrito>O que é apagado</Texto>
        {lista(APAGADO, 'trash-outline', cores.perigo)}
      </Cartao>
      <Cartao style={{ gap: 10 }}>
        <Texto negrito>O que continua</Texto>
        {lista(MANTIDO, 'archive-outline', cores.textoSuave)}
      </Cartao>

      {ativos.length > 0 ? (
        <Cartao style={{ gap: 10, borderColor: cores.aviso, borderWidth: 1 }}>
          <Texto negrito>Antes, conclua ou cancele os pedidos em andamento</Texto>
          {ativos.map((p) => (
            <Link key={p.id} onPress={() => router.push(`/pedido/${p.id}`)}>
              {`${p.pet.nome} · ${dataHora(p.agendadoPara)} · ${statusLabel(p.status, p.tipo)}`}
            </Link>
          ))}
        </Cartao>
      ) : (
        <>
          {comSenha ? (
            <Campo icone="lock-closed-outline" placeholder="Sua senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" />
          ) : (
            <Texto suave>Para confirmar, o Google vai pedir que você escolha sua conta de novo.</Texto>
          )}
          <Erro>{erro}</Erro>
          <Botao titulo="Excluir minha conta" variante="perigo" onPress={excluir} carregando={excluindo} />
        </>
      )}
    </Tela>
  );
}
