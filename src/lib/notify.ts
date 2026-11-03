import { Alert, Platform } from 'react-native';

/**
 * Avisos e confirmações. No celular, o Alert nativo. Na web, uma caixa do próprio app
 * (src/components/dialogos-web.tsx): o Alert do react-native-web não faz nada e alguns
 * navegadores embutidos cancelam window.alert/confirm sozinhos (o "Sair" nunca confirmava).
 */

export interface PedidoDialogo {
  titulo: string;
  mensagem?: string;
  /** Sem texto de confirmação = só aviso (um botão OK). */
  confirmar?: string;
  responder: (ok: boolean) => void;
}

let mostrar: ((p: PedidoDialogo) => void) | null = null;

/** A caixa da web se registra aqui ao montar (e sai ao desmontar). */
export function registrarDialogos(fn: ((p: PedidoDialogo) => void) | null) {
  mostrar = fn;
}

export function notify(title: string, message?: string) {
  if (Platform.OS !== 'web') return Alert.alert(title, message);
  if (mostrar) mostrar({ titulo: title, mensagem: message, responder: () => {} });
  else window.alert(message ? `${title}\n\n${message}` : title);
}

export function confirm(title: string, message: string, confirmText = 'Confirmar'): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (mostrar) return new Promise((resolve) => mostrar!({ titulo: title, mensagem: message, confirmar: confirmText, responder: resolve }));
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}
