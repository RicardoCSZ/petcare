import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BotoesSociais } from '@/components/botoes-sociais';
import { Botao, Campo, Erro, Logo, Tela, Texto, Titulo, cores } from '@/components/ui';
import { authErrorMessage } from '@/lib/authErrors';
import { criarPerfil } from '@/lib/api';
import { auth } from '@/lib/firebase';
import { definirPapelInicial } from '@/lib/papel-inicial';
import { aceitarTermos } from '@/lib/termos';

/** Criar conta. Com ?tipo=loja (link do login), já cria a conta como pet shop e vai para Minha loja. */
export default function Cadastro() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  const loja = tipo === 'loja';
  // Quem entra com Google por aqui também vira pet shop (a escolha de perfil usa isso).
  definirPapelInicial(loja ? 'petshop' : null);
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
      if (loja) {
        await criarPerfil(cred.user.uid, { papel: 'petshop', nome: nome.trim() });
        definirPapelInicial(null);
        router.replace('/loja');
      } else router.replace('/papel');
    } catch (e) {
      setErro(authErrorMessage(e));
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Tela fundo="#fff">
      <View style={{ alignItems: 'center', gap: 12 }}>
        {loja ? (
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="storefront" size={32} color={cores.azul} />
          </View>
        ) : (
          <Logo tamanho={40} comNome={false} />
        )}
        <Titulo centro>{loja ? 'Cadastre sua loja' : 'Crie sua conta'}</Titulo>
        <Texto suave centro>
          {loja ? 'Crie o acesso da loja. Depois você informa endereço, serviços e preços.' : 'Leva menos de um minuto.'}
        </Texto>
      </View>
      <Campo icone="person-outline" placeholder={loja ? 'Nome do responsável' : 'Nome completo'} value={nome} onChangeText={setNome} autoComplete="name" />
      <Campo icone="mail-outline" placeholder={loja ? 'E-mail da loja' : 'E-mail'} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo icone="lock-closed-outline" placeholder="Senha (mín. 6 caracteres)" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" />
      <Erro>{erro}</Erro>
      <Text style={{ color: cores.textoSuave, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
        Ao criar a conta, você aceita os{' '}
        <Text onPress={() => router.push('/termos')} style={{ color: cores.primaria, fontWeight: '700' }}>
          Termos de Uso e a Política de Privacidade
        </Text>
        .
      </Text>
      <Botao titulo={loja ? 'Criar acesso da loja' : 'Criar conta'} onPress={criar} carregando={carregando} />
      <BotoesSociais texto="ou cadastre-se com" />
    </Tela>
  );
}
