import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';

import { authErrorMessage } from '@/lib/authErrors';
import { entrarComGoogle } from '@/lib/googleAuth';
import { notify } from '@/lib/notify';

import { Botao, Divisor, Erro } from './ui';

/** "ou" + Continuar com Google / Apple. Usuário Google novo cai na escolha de perfil (via "/"). */
export function BotoesSociais() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function google() {
    setErro('');
    setOcupado(true);
    try {
      if ((await entrarComGoogle()) === 'ok') router.replace('/');
    } catch (e) {
      setErro(authErrorMessage(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <Divisor texto="ou" />
      <Botao
        titulo="Continuar com Google"
        variante="claro"
        carregando={ocupado}
        icone={<Ionicons name="logo-google" size={18} color="#DB4437" />}
        onPress={google}
      />
      <Botao
        titulo="Continuar com Apple"
        variante="claro"
        icone={<Ionicons name="logo-apple" size={20} color="#000" />}
        onPress={() => notify('Em breve', 'Login com Apple chega junto com a versão para iPhone.')}
      />
      <Erro>{erro}</Erro>
    </>
  );
}
