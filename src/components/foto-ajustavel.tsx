import { useEffect, useRef, useState } from 'react';
import { Image, PanResponder, View, type LayoutChangeEvent } from 'react-native';

import type { AjusteFoto } from '@/lib/types';

export const AJUSTE_PADRAO: AjusteFoto = { x: 0.5, y: 0.5, zoom: 1 };
export const ZOOM_MAX = 3;

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Foto que preenche o quadro (como resizeMode "cover") com enquadramento escolhido pelo dono:
 * `x`/`y` = ponto da imagem (0–1) que fica no centro do quadro; `zoom` = 1 a ZOOM_MAX.
 * Com `onChange`, arrastar move a foto (modo de ajuste).
 */
export function FotoAjustada({
  uri,
  ajuste,
  onChange,
}: {
  uri: string;
  ajuste?: AjusteFoto | null;
  onChange?: (a: AjusteFoto) => void;
}) {
  const [quadro, setQuadro] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const a = ajuste ?? AJUSTE_PADRAO;

  useEffect(() => {
    Image.getSize(uri, (w, h) => setNatural({ w, h }), () => {});
  }, [uri]);

  // Tamanho da imagem na tela: cobre o quadro e aplica o zoom.
  const escala = Math.max(quadro.w / natural.w, quadro.h / natural.h) * limitar(a.zoom, 1, ZOOM_MAX);
  const dw = natural.w * escala;
  const dh = natural.h * escala;
  // Limites do centro para nunca aparecer borda vazia.
  const xMin = dw ? quadro.w / 2 / dw : 0.5;
  const yMin = dh ? quadro.h / 2 / dh : 0.5;
  const x = limitar(a.x, xMin, 1 - xMin);
  const y = limitar(a.y, yMin, 1 - yMin);

  // O PanResponder é criado uma vez; lê os valores atuais pela ref.
  const atual = useRef({ x, y, dw, dh, xMin, yMin, zoom: a.zoom, onChange });
  atual.current = { x, y, dw, dh, xMin, yMin, zoom: a.zoom, onChange };
  const inicio = useRef({ x, y });

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !!atual.current.onChange,
      onMoveShouldSetPanResponder: () => !!atual.current.onChange,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        inicio.current = { x: atual.current.x, y: atual.current.y };
      },
      onPanResponderMove: (_e, g) => {
        const c = atual.current;
        if (!c.onChange || !c.dw) return;
        c.onChange({
          zoom: c.zoom,
          x: limitar(inicio.current.x - g.dx / c.dw, c.xMin, 1 - c.xMin),
          y: limitar(inicio.current.y - g.dy / c.dh, c.yMin, 1 - c.yMin),
        });
      },
    }),
  ).current;

  return (
    <View
      style={{ flex: 1, overflow: 'hidden' }}
      onLayout={(e: LayoutChangeEvent) => setQuadro({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      {...(onChange ? pan.panHandlers : {})}>
      {quadro.w > 0 && (
        <Image
          source={{ uri }}
          style={{ position: 'absolute', width: dw, height: dh, left: quadro.w / 2 - x * dw, top: quadro.h / 2 - y * dh }}
        />
      )}
    </View>
  );
}
