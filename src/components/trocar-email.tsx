import { EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail, type User } from 'firebase/auth';
import { useState } from 'react';
import { View } from 'react-native';

import { authErrorMessage } from '@/lib/authErrors';
import { notify } from '@/lib/notify';

import { Botao, Campo, Erro, Texto } from './ui';

/**
 * Trocar o e-mail da conta (ex.: cadastrado com erro de digitação). Pede a senha atual e manda um
 * link de confirmação para o e-mail novo: só muda depois que a pessoa abre o link, então um
 * endereço errado nunca vira o e-mail da conta.
 */
export function TrocarEmail({ user }: { user: User }) {
  const [aberto, setAberto] = useState(false);
  const [novo, setNovo] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setErro('');
    const email = novo.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErro('Digite um e-mail válido.');
    if (email === user.email?.toLowerCase()) return setErro('Esse já é o e-mail da conta.');
    if (!senha) return setErro('Digite sua senha atual.');
    setEnviando(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', senha));
      await verifyBeforeUpdateEmail(user, email);
      notify(
        'Confirme o novo e-mail',
        `Enviamos um link para ${email}. O e-mail da conta só muda depois que você abrir esse link. Depois, entre com o e-mail novo.`,
      );
      setAberto(false);
      setNovo('');
      setSenha('');
    } catch (e) {
      setErro(authErrorMessage(e));
    } finally {
      setEnviando(false);
    }
  }

  if (!aberto) return <Botao titulo="Trocar e-mail" variante="claro" onPress={() => setAberto(true)} />;

  return (
    <View style={{ gap: 10 }}>
      <Texto suave tamanho={13}>
        Digite o e-mail novo e sua senha. Mandamos um link de confirmação para o e-mail novo.
      </Texto>
      <Campo rotulo="E-mail novo" value={novo} onChangeText={setNovo} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} icone="mail-outline" />
      <Campo rotulo="Senha atual" value={senha} onChangeText={setSenha} secureTextEntry icone="lock-closed-outline" />
      {erro ? <Erro>{erro}</Erro> : null}
      <Botao titulo="Enviar link de confirmação" carregando={enviando} onPress={enviar} />
      <Botao titulo="Cancelar" variante="claro" onPress={() => setAberto(false)} />
    </View>
  );
}
