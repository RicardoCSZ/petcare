import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

import { registrarDialogos, type PedidoDialogo } from '@/lib/notify';

import { cores } from './ui';

/** Caixa de aviso / confirmação do app na web (fila: um de cada vez). Montada uma vez no layout. */
export function DialogosWeb() {
  const [fila, setFila] = useState<PedidoDialogo[]>([]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registrarDialogos((p) => setFila((f) => [...f, p]));
    return () => registrarDialogos(null);
  }, []);

  const atual = fila[0];
  if (!atual) return null;

  function fechar(ok: boolean) {
    atual!.responder(ok);
    setFila((f) => f.slice(1));
  }

  const ehConfirmacao = !!atual.confirmar;
  const perigo = ehConfirmacao && /sair|excluir|apagar|cancelar|recusar|encerrar/i.test(atual.confirmar!);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => fechar(false)}>
      <Pressable
        onPress={() => fechar(false)}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Pressable
          onPress={() => {}}
          accessibilityRole="alert"
          style={{ width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 18, padding: 20, gap: 10 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }}>{atual.titulo}</Text>
          {atual.mensagem ? <Text style={{ color: cores.textoSuave, lineHeight: 21 }}>{atual.mensagem}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            {ehConfirmacao && (
              <Pressable onPress={() => fechar(false)} accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 }}>
                <Text style={{ color: cores.textoSuave, fontWeight: '700' }}>Cancelar</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => fechar(true)}
              accessibilityRole="button"
              style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: perigo ? cores.perigo : cores.primaria }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{atual.confirmar ?? 'OK'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
