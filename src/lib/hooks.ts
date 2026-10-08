import { useEffect, useState } from 'react';

type Watcher<A extends unknown[], T> = (...args: [...A, (v: T) => void]) => () => void;

/**
 * Assina um listener do Firestore (watchX de api.ts) e devolve o último valor.
 * `undefined` = carregando. `args` null = não assina (ex.: sem usuário ou sem permissão).
 *
 *   const pedido = useWatch(watchPedido, [id]);
 */
export function useWatch<A extends (string | number | boolean)[], T>(watch: Watcher<A, T>, args: A | null): T | undefined {
  const [estado, setEstado] = useState<{ chave: string; valor: T }>();
  const chave = args === null ? '' : JSON.stringify(args);

  useEffect(() => {
    if (args === null) return;
    return watch(...args, (valor: T) => setEstado({ chave, valor }));
    // `chave` resume `args`; `watch` é sempre uma função estável de api.ts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  // Nunca devolve o valor de argumentos anteriores (ex.: outro id) enquanto o novo carrega.
  return estado?.chave === chave ? estado.valor : undefined;
}
