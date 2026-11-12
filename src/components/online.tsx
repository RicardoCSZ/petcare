import { useEffect } from 'react';
import { AppState, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { BATIDA_MS, marcarPresenca, useMostrarOnline, useOnline } from '@/lib/online';

import { Avatar, cores, type NomeIcone } from './ui';

/** Sem tela: com alguém logado e o app em primeiro plano, avisa que está online a cada minuto. */
export function MarcadorOnline() {
  const { user } = useAuth();
  const uid = user?.uid;
  const mostrar = useMostrarOnline();

  useEffect(() => {
    if (!uid || !mostrar) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const ligar = () => {
      void marcarPresenca(uid, true);
      if (!timer) timer = setInterval(() => void marcarPresenca(uid, true), BATIDA_MS);
    };
    const desligar = () => {
      if (timer) clearInterval(timer);
      timer = null;
      void marcarPresenca(uid, false);
    };
    if (AppState.currentState !== 'background') ligar();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? ligar() : s === 'background' ? desligar() : undefined));
    return () => {
      sub.remove();
      desligar();
    };
  }, [uid, mostrar]);

  return null;
}

/** Bolinha verde de "online" no canto do avatar. */
export function PontoOnline({ tamanho }: { tamanho: number }) {
  const d = Math.max(12, Math.round(tamanho * 0.26));
  return (
    <View
      accessibilityLabel="Online agora"
      style={{ position: 'absolute', right: 0, bottom: 0, width: d, height: d, borderRadius: d / 2, backgroundColor: cores.sucesso, borderWidth: 2.5, borderColor: '#fff' }}
    />
  );
}

/** Avatar de outra pessoa com a bolinha verde quando ela está com o app aberto. */
export function AvatarOnline({ uid, foto, nome, tamanho = 48, icone }: { uid?: string | null; foto?: string | null; nome?: string; tamanho?: number; icone?: NomeIcone }) {
  const online = useOnline(uid);
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Avatar foto={foto} nome={nome} tamanho={tamanho} icone={icone} />
      {online && <PontoOnline tamanho={tamanho} />}
    </View>
  );
}
