import { Platform } from 'react-native';

/**
 * Abre a impressão do sistema com um documento HTML ("Salvar como PDF"), como no CareLink.
 * No celular precisa do expo-print, que só existe nos APKs novos: devolve false quando falta, para
 * quem chamou oferecer outra saída (ex.: compartilhar um resumo em texto).
 */
export async function imprimirHtml(html: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const w = window.open('', '_blank');
    if (!w) return false;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
    return true;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Print = require('expo-print') as typeof import('expo-print');
    await Print.printAsync({ html });
    return true;
  } catch {
    return false;
  }
}

export const escaparHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
