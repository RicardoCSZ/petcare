import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { autenticarBiometria, biometriaAtiva } from '@/lib/biometria';

import { LogoMarca } from './logo-marca';
import { Botao, cores } from './ui';

/** Voltou do segundo plano depois disso: pede de novo. */
const TRAVAR_DEPOIS_MS = 60_000;

const cobreTudo = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#fff' } as const;

/**
 * Com "Entrar com biometria" ligado, o app abre travado e pede a digital ou o rosto; trava de novo
 * depois de um minuto em segundo plano. Quem acabou de digitar a senha não precisa confirmar.
 */
export function TravaBiometria({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const uid = user?.uid;
  // Travado até saber: não mostra dados por uma fração de segundo ao abrir.
  const [estado, setEstado] = useState<{ uid: string; travado: boolean } | null>(null);
  const foiParaFundo = useRef<number | null>(null);
  const pedindo = useRef(false);
  const estavaSemConta = useRef(false);

  const desbloquear = useCallback(async () => {
    if (!uid || pedindo.current) return;
    pedindo.current = true;
    const ok = await autenticarBiometria();
    pedindo.current = false;
    if (ok) setEstado({ uid, travado: false });
  }, [uid]);

  useEffect(() => {
    if (!loading && !uid) estavaSemConta.current = true;
  }, [loading, uid]);

  useEffect(() => {
    if (!uid) return;
    let cancelado = false;
    // Sessão que acabou de nascer na tela de login: a senha já confirmou quem é.
    const acabouDeEntrar = estavaSemConta.current;
    estavaSemConta.current = false;
    biometriaAtiva(uid).then((ativa) => {
      if (cancelado) return;
      const travar = ativa && !acabouDeEntrar;
      setEstado({ uid, travado: travar });
      if (travar) void desbloquear();
    });
    return () => {
      cancelado = true;
    };
  }, [uid, desbloquear]);

  useEffect(() => {
    if (!uid) return;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'background') foiParaFundo.current = Date.now();
      if (s === 'active' && foiParaFundo.current && Date.now() - foiParaFundo.current > TRAVAR_DEPOIS_MS) {
        foiParaFundo.current = null;
        if (await biometriaAtiva(uid)) {
          setEstado({ uid, travado: true });
          void desbloquear();
        }
      }
    });
    return () => sub.remove();
  }, [uid, desbloquear]);

  // O app fica montado por baixo: desmontar perderia a tela aberta por uma notificação.
  const conferindo = Platform.OS !== 'web' && !!uid && estado?.uid !== uid;
  const travado = !!uid && estado?.uid === uid && estado.travado;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {conferindo ? <View style={cobreTudo} /> : null}
      {travado ? (
        <View style={[cobreTudo, { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }]}>
          <LogoMarca tamanho={90} />
          <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>Petrilha bloqueado</Text>
          <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>Use sua digital ou reconhecimento facial para entrar.</Text>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
            <Botao titulo="Desbloquear" icone={<Ionicons name="finger-print" size={18} color="#fff" />} onPress={desbloquear} />
            <Botao titulo="Sair da conta" variante="claro" onPress={logout} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
