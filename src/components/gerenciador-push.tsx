import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { completarGeo } from '@/lib/api';
import { configurarNotificacoes, registrarPush } from '@/lib/push';

configurarNotificacoes();

/** Registra o aparelho para push depois do cadastro completo e abre a tela da notificação tocada. */
export function GerenciadorPush() {
  const { user, perfil } = useAuth();
  const pronto = Boolean(user && perfil?.onboarded);

  useEffect(() => {
    if (pronto && user) registrarPush(user.uid);
  }, [pronto, user]);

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
