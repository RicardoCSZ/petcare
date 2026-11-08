import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { completarGeo } from '@/lib/api';
import { compartilharToken } from '@/lib/familia';
import { validarMinhaIndicacao } from '@/lib/indicacao';
import { configurarNotificacoes, registrarPush } from '@/lib/push';

configurarNotificacoes();

/** Registra o aparelho para push depois do cadastro completo e abre a tela da notificação tocada. */
export function GerenciadorPush() {
  const { user, perfil } = useAuth();
  const pronto = Boolean(user && perfil?.onboarded);

  // Co-tutor: o aparelho também recebe os avisos de cuidado da família que acompanha.
  const familiaDe = perfil?.familiaDe ?? null;
  useEffect(() => {
    if (!pronto || !user) return;
    void registrarPush(user.uid).then((token) => {
      if (token && familiaDe) void compartilharToken(familiaDe, user.uid, token).catch(() => {});
    });
  }, [pronto, user, familiaDe]);

  // Indique e ganhe: a indicação vale quando o prestador ganha o selo ou o tutor conclui um serviço.
  const verificado = !!perfil?.verificado;
  useEffect(() => {
    if (pronto && perfil) void validarMinhaIndicacao(perfil).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, verificado, user?.uid]);

  // Perfis criados antes da distância por bairro ganham a coordenada na primeira abertura.
  const semGeo = pronto && perfil && !perfil.geo;
  useEffect(() => {
    if (semGeo && user && perfil) void completarGeo(user.uid, perfil);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semGeo, user?.uid]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    function abrir(n: Notifications.Notification) {
      const url = n.request.content.data?.url;
      if (typeof url === 'string') router.push(url as Href);
    }
    // App aberto pelo toque na notificação.
    Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r?.notification) abrir(r.notification);
    });
    // Tocou com o app aberto ou em segundo plano.
    const sub = Notifications.addNotificationResponseReceivedListener((r) => abrir(r.notification));
    return () => sub.remove();
  }, []);

  return null;
}
