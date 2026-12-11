import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Linking, Platform, Switch, Text, View } from 'react-native';

import { TrocarEmail } from '@/components/trocar-email';
import { Botao, Cartao, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { definirMostrarOnline, useMostrarOnline } from '@/lib/online';
import { autenticarBiometria, biometriaAtiva, biometriaDisponivel, definirBiometria } from '@/lib/biometria';
import { entrouComSenha } from '@/lib/conta';
import { auth } from '@/lib/firebase';
import { notify } from '@/lib/notify';

/** Configurações: conta (e-mail, senha), notificações e exclusão da conta. */
export default function Configuracoes() {
  const { user } = useAuth();
  const [notificacoes, setNotificacoes] = useState<'ativas' | 'bloqueadas' | 'web' | null>(null);
  const [enviando, setEnviando] = useState(false);
  // null = celular sem biometria (ou web): a opção não aparece.
  const [biometria, setBiometria] = useState<boolean | null>(null);
  const mostrarOnline = useMostrarOnline();

  useEffect(() => {
    if (Platform.OS === 'web') return setNotificacoes('web');
    Notifications.getPermissionsAsync()
      .then((p) => setNotificacoes(p.granted ? 'ativas' : 'bloqueadas'))
      .catch(() => setNotificacoes('bloqueadas'));
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    biometriaDisponivel().then(async (ok) => setBiometria(ok ? await biometriaAtiva(uid) : null));
  }, [uid]);

  if (!user) return null;
  const comSenha = entrouComSenha(user);

  async function redefinirSenha() {
    if (!user?.email) return;
    setEnviando(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      notify('E-mail enviado', `Enviamos um link para ${user.email} para você criar uma nova senha.`);
    } catch {
      notify('Erro', 'Não foi possível enviar o e-mail. Tente de novo em alguns minutos.');
    } finally {
      setEnviando(false);
    }
  }

  async function trocarBiometria(ativa: boolean) {
    // Confirma antes: quem pega o celular desbloqueado não liga nem desliga sozinho.
    if (!(await autenticarBiometria(ativa ? 'Ativar entrada com biometria' : 'Desativar entrada com biometria'))) return;
    await definirBiometria(user!.uid, ativa);
    setBiometria(ativa);
  }

  return (
    <Tela>
      <Subtitulo>Conta</Subtitulo>
      <Cartao style={{ gap: 4 }}>
        <Texto suave tamanho={13}>
          E-mail
        </Texto>
        <Texto>{user.email}</Texto>
        <Texto suave tamanho={13}>
          {comSenha ? 'Entra com e-mail e senha' : 'Entra com a conta Google'}
        </Texto>
      </Cartao>
      {comSenha ? (
        <>
          <Botao titulo="Redefinir senha" variante="secundario" carregando={enviando} onPress={redefinirSenha} />
          <TrocarEmail user={user} />
        </>
      ) : (
        <Texto suave tamanho={13}>
          A senha é a da sua conta Google; para trocá-la, use as configurações do Google.
        </Texto>
      )}

      {biometria !== null && (
        <>
          <Subtitulo>Segurança</Subtitulo>
          <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="finger-print" size={22} color={cores.primaria} />
            <View style={{ flex: 1 }}>
              <Texto negrito>Entrar com biometria</Texto>
              <Texto suave tamanho={13}>
                Pede a digital ou o rosto ao abrir o app. A biometria fica só no seu celular.
              </Texto>
            </View>
            <Switch value={biometria} onValueChange={trocarBiometria} trackColor={{ true: cores.primaria }} accessibilityLabel="Entrar com biometria" />
          </Cartao>
        </>
      )}

      <Subtitulo>Notificações</Subtitulo>
      <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons
          name={notificacoes === 'ativas' ? 'notifications' : 'notifications-off-outline'}
          size={22}
          color={notificacoes === 'ativas' ? cores.primaria : cores.textoSuave}
        />
        <View style={{ flex: 1 }}>
          <Texto negrito>
            {notificacoes === 'ativas' ? 'Ativas' : notificacoes === 'bloqueadas' ? 'Desligadas neste aparelho' : notificacoes === 'web' ? 'Só no app do celular' : '…'}
          </Texto>
          <Texto suave tamanho={13}>
            Avisos de pedidos, etapas do serviço, mensagens e fotos.
          </Texto>
        </View>
      </Cartao>
      {notificacoes === 'bloqueadas' && <Botao titulo="Abrir ajustes do celular" variante="secundario" onPress={() => Linking.openSettings()} />}

      <Subtitulo>Privacidade</Subtitulo>
      <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: mostrarOnline ? cores.sucesso : cores.borda, marginHorizontal: 5 }} />
        <View style={{ flex: 1 }}>
          <Texto negrito>Mostrar quando estou online</Texto>
          <Texto suave tamanho={13}>
            Uma bolinha verde na sua foto avisa que você está com o app aberto. Desligado, você também não aparece online.
          </Texto>
        </View>
        <Switch
          value={mostrarOnline}
          onValueChange={(v) => void definirMostrarOnline(user.uid, v)}
          trackColor={{ true: cores.primaria }}
          accessibilityLabel="Mostrar quando estou online"
        />
      </Cartao>
      <Botao titulo="Termos e privacidade" variante="claro" onPress={() => router.push('/termos')} />
      <Botao titulo="Excluir minha conta" variante="perigoContorno" onPress={() => router.push('/excluir-conta')} />

      <Text style={{ color: cores.textoSuave, textAlign: 'center', marginTop: 24, fontSize: 12 }}>Petrilha v{Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </Tela>
  );
}
