import { Redirect, router } from 'expo-router';
import { getRedirectResult, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { BotoesSociais } from '@/components/botoes-sociais';
import { Botao, Campo, Erro, Link, Logo, Tela, Titulo, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { authErrorMessage } from '@/lib/authErrors';
import { auth } from '@/lib/firebase';
import { notify } from '@/lib/notify';

/** Tela 2 — Login. */
export default function Login() {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  // Web: erro de um login Google por redirecionamento (o sucesso chega pelo onAuthStateChanged).
  useEffect(() => {
    if (Platform.OS === 'web') getRedirectResult(auth).catch((e) => setErro(authErrorMessage(e)));
  }, []);

  if (user) return <Redirect href="/" />;

  async function entrar() {
    setErro('');
    if (!email.trim() || !senha) return setErro('Preencha e-mail e senha.');
    setCarregando(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
      router.replace('/');
    } catch (e) {
      setErro(authErrorMessage(e));
    } finally {
      setCarregando(false);
    }
  }

  async function esqueci() {
    if (!email.trim()) return setErro('Digite seu e-mail acima para recuperar a senha.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      notify('E-mail enviado', 'Verifique sua caixa de entrada para redefinir a senha.');
    } catch (e) {
      setErro(authErrorMessage(e));
    }
  }

  return (
    <Tela edges={['top', 'bottom']} fundo="#fff">
      <View style={{ alignItems: 'center', marginTop: 32, marginBottom: 8, gap: 16 }}>
        <Logo tamanho={52} />
        <Titulo centro>Faça seu login</Titulo>
      </View>
      <Campo icone="person-outline" placeholder="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo icone="lock-closed-outline" placeholder="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="password" onSubmitEditing={entrar} />
      <Erro>{erro}</Erro>
      <Botao titulo="Entrar" onPress={entrar} carregando={carregando} />
      <Link onPress={esqueci}>Esqueci minha senha</Link>
      <BotoesSociais />
      <Text style={{ textAlign: 'center', color: cores.textoSuave, marginTop: 8 }}>
        Não tem uma conta?{' '}
        <Text onPress={() => router.push('/cadastro')} style={{ color: cores.primaria, fontWeight: '700' }}>
          Cadastre-se
        </Text>
      </Text>
    </Tela>
  );
}
