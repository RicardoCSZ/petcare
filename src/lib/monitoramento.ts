import * as Sentry from '@sentry/react-native';

/**
 * Monitoramento de erros (Sentry). Ligado só com EXPO_PUBLIC_SENTRY_DSN e fora do modo de
 * desenvolvimento. Não manda dados pessoais: o usuário é identificado só pelo uid.
 */

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
export const monitoramentoAtivo = Boolean(dsn) && !__DEV__;

export function iniciarMonitoramento() {
  if (!monitoramentoAtivo) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    environment: process.env.EXPO_PUBLIC_AMBIENTE ?? 'producao',
  });
}

/** Envolve o componente raiz (captura erros de renderização). Sem DSN, devolve o próprio componente. */
export function comMonitoramento(Componente: () => React.JSX.Element) {
  return monitoramentoAtivo ? Sentry.wrap(Componente) : Componente;
}

export function identificarUsuario(uid: string | null) {
  if (monitoramentoAtivo) Sentry.setUser(uid ? { id: uid } : null);
}

/** Erro tratado que vale registrar (ex.: falha ao salvar um pedido). */
export function registrarErro(e: unknown, contexto?: string) {
  if (monitoramentoAtivo) Sentry.captureException(e, contexto ? { tags: { contexto } } : undefined);
}
