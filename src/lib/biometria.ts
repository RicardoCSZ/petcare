import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

type LocalAuth = typeof import('expo-local-authentication');

/**
 * Carregado sob demanda: os APKs antigos não têm a parte nativa deste módulo e importar direto
 * derrubaria o app. Sem ele, a opção simplesmente não aparece.
 */
function carregar(): LocalAuth | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-local-authentication') as LocalAuth;
  } catch {
    return null;
  }
}

/**
 * Entrar com biometria (como no CareLink): digital ou rosto, com a senha do celular como
 * alternativa. O login do Firebase continua salvo no aparelho; isto só protege a abertura do app.
 * A escolha é por conta e por aparelho (AsyncStorage), nunca vai para o servidor.
 */
const chave = (uid: string) => `petcare.biometria.${uid}`;

/** O celular tem leitor e uma digital ou rosto cadastrado. Nunca na web. */
export async function biometriaDisponivel() {
  const la = carregar();
  if (!la) return false;
  try {
    return (await la.hasHardwareAsync()) && (await la.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function biometriaAtiva(uid: string) {
  if (!carregar()) return false;
  try {
    return (await AsyncStorage.getItem(chave(uid))) === '1';
  } catch {
    return false;
  }
}

export async function definirBiometria(uid: string, ativa: boolean) {
  if (ativa) await AsyncStorage.setItem(chave(uid), '1');
  else await AsyncStorage.removeItem(chave(uid));
}

/** Mostra a tela do sistema; true quando a pessoa foi reconhecida. */
export async function autenticarBiometria(mensagem = 'Desbloquear o Petrilha') {
  const la = carregar();
  if (!la) return false;
  try {
    const r = await la.authenticateAsync({
      promptMessage: mensagem,
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar senha do celular',
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}
