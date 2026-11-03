import { Redirect, router } from 'expo-router';
import { getRedirectResult, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, Text, View } from 'react-native';

import { BotoesSociais } from '@/components/botoes-sociais';
import { LogoMarca } from '@/components/logo-marca';
import { Botao, Campo, Erro, Tela, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { authErrorMessage } from '@/lib/authErrors';
import { auth } from '@/lib/firebase';
import { notify } from '@/lib/notify';

/** Tela 2 — Login (no estilo do CareLink: marca, saudação, e-mail e senha, Google e Apple). */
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
      <View style={{ alignItems: 'center', marginTop: 40 }}>
        <LogoMarca tamanho={84} />
        <Text style={{ fontSize: 34, fontWeight: '800', color: cores.primaria, marginTop: 18, letterSpacing: -0.5 }}>PetCare</Text>
        <Text style={{ fontSize: 16, color: cores.texto, marginTop: 6 }}>Bem-vindo de volta!</Text>
      </View>

      <View style={{ gap: 14, marginTop: 28 }}>
        <Campo icone="mail-outline" placeholder="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Campo
          icone="lock-closed-outline"
          placeholder="Senha"
          value={senha}
          onChangeText={setSenha}
          secureTextEntry
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={entrar}
        />
        <Pressable onPress={esqueci} style={{ alignSelf: 'flex-end' }} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 14 }}>Esqueceu sua senha?</Text>
        </Pressable>
        <Erro>{erro}</Erro>
        <Botao titulo="Entrar" onPress={entrar} carregando={carregando} />
      </View>

      <BotoesSociais />

      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
        <Text style={{ color: cores.texto }}>Não tem uma conta? </Text>
        <Pressable onPress={() => router.push('/cadastro')} hitSlop={8} accessibilityRole="link">
          <Text style={{ color: cores.primaria, fontWeight: '700' }}>Cadastre-se</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={() => router.push({ pathname: '/cadastro', params: { tipo: 'loja' } })}
        accessibilityRole="link"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          marginTop: 18,
          padding: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: cores.borda,
          backgroundColor: pressed ? cores.fundo : '#fff',
        })}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="storefront" size={18} color={cores.azul} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: cores.texto, fontWeight: '700' }}>É um pet shop?</Text>
          <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13 }}>Cadastre sua loja</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
      </Pressable>
    </Tela>
  );
}
