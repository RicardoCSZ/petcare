import { router } from 'expo-router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BotoesSociais } from '@/components/botoes-sociais';
import { Botao, Campo, Erro, Logo, Tela, Texto, Titulo, cores } from '@/components/ui';
import { authErrorMessage } from '@/lib/authErrors';
import { auth } from '@/lib/firebase';
import { aceitarTermos } from '@/lib/termos';

export default function Cadastro() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function criar() {
    setErro('');
    if (!nome.trim() || !email.trim() || !senha) return setErro('Preencha todos os campos.');
    setCarregando(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), senha);
      await updateProfile(cred.user, { displayName: nome.trim() });
      await aceitarTermos(cred.user.uid).catch(() => {}); // se falhar, a tela de termos pede de novo
      router.replace('/papel');
    } catch (e) {
      setErro(authErrorMessage(e));
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Tela fundo="#fff">
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Logo tamanho={40} comNome={false} />
        <Titulo centro>Crie sua conta</Titulo>
        <Texto suave centro>Leva menos de um minuto.</Texto>
      </View>
      <Campo icone="person-outline" placeholder="Nome completo" value={nome} onChangeText={setNome} autoComplete="name" />
      <Campo icone="mail-outline" placeholder="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo icone="lock-closed-outline" placeholder="Senha (mín. 6 caracteres)" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" />
      <Erro>{erro}</Erro>
      <Text style={{ color: cores.textoSuave, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
        Ao criar a conta, você aceita os{' '}
        <Text onPress={() => router.push('/termos')} style={{ color: cores.primaria, fontWeight: '700' }}>
          Termos de Uso e a Política de Privacidade
        </Text>
        .
      </Text>
      <Botao titulo="Criar conta" onPress={criar} carregando={carregando} />
      <BotoesSociais texto="ou cadastre-se com" />
    </Tela>
  );
}
