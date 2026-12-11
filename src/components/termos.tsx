import { useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { notify } from '@/lib/notify';
import { TERMOS, VERSAO_TERMOS, aceitarTermos, watchConsentimento, type Consentimento } from '@/lib/termos';

import { Botao, Tela, cores } from './ui';

/** Texto dos termos (tela de leitura e tela de aceite). */
export function TextoTermos() {
  return (
    <View style={{ gap: 16 }}>
      {TERMOS.map((s) => (
        <View key={s.titulo} style={{ gap: 6 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }}>{s.titulo}</Text>
          <Text style={{ fontSize: 14, lineHeight: 21, color: cores.textoSuave }}>{s.texto}</Text>
        </View>
      ))}
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>Versão {VERSAO_TERMOS.split('-').reverse().join('/')}</Text>
    </View>
  );
}

/**
 * Quem entrou precisa ter aceitado a versão atual dos termos para usar o app
 * (versão nova é pedida de novo). Telas de quem não entrou não passam por aqui.
 */
export function PortaTermos({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const uid = user?.uid;
  const [consent, setConsent] = useState<{ uid: string; c: Consentimento | null } | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => (uid ? watchConsentimento(uid, (c) => setConsent({ uid, c })) : undefined), [uid]);

  if (!uid) return <>{children}</>;
  // Ainda carregando: deixa o app mostrar o próprio carregamento, sem piscar a tela de termos.
  if (consent?.uid !== uid) return <>{children}</>;
  if (consent.c?.versao === VERSAO_TERMOS) return <>{children}</>;

  async function aceitar() {
    if (!uid) return;
    setSalvando(true);
    try {
      await aceitarTermos(uid);
    } catch {
      notify('Erro', 'Não foi possível registrar o aceite. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela
      edges={['top', 'bottom']}
      rodape={
        <View style={{ gap: 8 }}>
          <Botao titulo="Li e aceito" onPress={aceitar} carregando={salvando} />
          <Botao titulo="Sair" variante="secundario" onPress={logout} />
        </View>
      }>
      <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>
        {consent.c ? 'Nossos termos foram atualizados' : 'Termos de Uso e Privacidade'}
      </Text>
      <Text style={{ color: cores.textoSuave, lineHeight: 20 }}>Para continuar usando o Petrilha, leia e aceite os termos abaixo.</Text>
      <TextoTermos />
    </Tela>
  );
}
