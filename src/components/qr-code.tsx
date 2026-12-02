import { useMemo } from 'react';
import { View } from 'react-native';

import { gerarQrCode } from '@/lib/qrcode';

/**
 * QR Code desenhado com Views (sem biblioteca nativa). Cada linha junta os módulos escuros
 * seguidos em um só retângulo, para não criar milhares de Views.
 */
export function QrCode({ valor, tamanho = 220 }: { valor: string; tamanho?: number }) {
  const linhas = useMemo(() => {
    const m = gerarQrCode(valor, 'M');
    return m.map((linha) => {
      const runs: { x: number; w: number }[] = [];
      let ini = -1;
      linha.forEach((escuro, x) => {
        if (escuro && ini < 0) ini = x;
        if ((!escuro || x === linha.length - 1) && ini >= 0) {
          runs.push({ x: ini, w: (escuro ? x + 1 : x) - ini });
          ini = -1;
        }
      });
      return runs;
    });
  }, [valor]);

  const n = linhas.length;
  const margem = 4; // zona de silêncio exigida pelo padrão
  const celula = tamanho / (n + margem * 2);

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="QR Code do Pix"
      style={{ width: tamanho, height: tamanho, backgroundColor: '#fff', padding: celula * margem }}>
      {linhas.map((runs, y) => (
        <View key={y} style={{ height: celula, flexDirection: 'row', position: 'relative' }}>
          {runs.map((r) => (
            <View key={r.x} style={{ position: 'absolute', left: r.x * celula, width: r.w * celula + 0.5, height: celula + 0.5, backgroundColor: '#000' }} />
          ))}
        </View>
      ))}
    </View>
  );
}
