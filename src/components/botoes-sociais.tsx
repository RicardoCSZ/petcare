import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { authErrorMessage } from '@/lib/authErrors';
import { entrarComGoogle } from '@/lib/googleAuth';
import { notify } from '@/lib/notify';

import { Erro, cores } from './ui';

/**
 * Divisor "ou entre com" + Google e Apple lado a lado (como no CareLink).
 * Usuário Google novo cai na escolha de perfil (via "/").
 */
export function BotoesSociais({ texto = 'ou entre com', meio }: { texto?: string; /** Botão entre Google e Apple (ex.: pet shop no login). */ meio?: (estilo: object) => ReactNode }) {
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

  const botao = {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 12,
    backgroundColor: '#fff',
  } as const;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 12 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
        <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{texto}</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Pressable style={botao} onPress={google} disabled={ocupado} accessibilityRole="button" accessibilityLabel="Entrar com Google">
          {ocupado ? <ActivityIndicator size="small" color="#EA4335" /> : <Ionicons name="logo-google" size={18} color="#EA4335" />}
          <Text style={{ fontSize: 15, color: cores.texto, fontWeight: '600' }}>Google</Text>
        </Pressable>
        {meio?.(botao)}
        {/* Apple precisa de conta Apple Developer: por enquanto só avisa. */}
        <Pressable
          style={botao}
          onPress={() => notify('Em breve', 'Login com Apple chega junto com a versão para iPhone. Por enquanto, entre com Google ou e-mail.')}
          accessibilityRole="button"
          accessibilityLabel="Entrar com Apple">
          <Ionicons name="logo-apple" size={19} color="#000" />
          <Text style={{ fontSize: 15, color: cores.texto, fontWeight: '600' }}>Apple</Text>
        </Pressable>
      </View>
      <Erro>{erro}</Erro>
    </View>
  );
}
