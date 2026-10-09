import { useState } from 'react';
import { Image, Platform, Text, View, type LayoutChangeEvent } from 'react-native';

import type { PontoGeo } from '@/lib/geo';

import { cores } from './ui';

/**
 * Mapa leve com dados do OpenStreetMap montado com as imagens dos quadrados (tiles) — sem chave
 * de API e sem módulo nativo. Mostra o trajeto (pontos) e a posição atual (marcador) centralizada.
 * Tiles da CARTO: o tile.openstreetmap.org bloqueia apps ("Access blocked") pela política de uso.
 * Antes de escalar, trocar por um provedor com plano (ex.: MapTiler ou CARTO pago).
 */

const TILE = 256;
const SUBDOMINIOS = ['a', 'b', 'c', 'd'];
// Navegadores não deixam definir User-Agent (mandam a origem da página).
const HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'PetCare/1.0 (app)' };
const urlTile = (x: number, y: number) =>
  `https://${SUBDOMINIOS[Math.abs(x + y) % 4]}.basemaps.cartocdn.com/rastertiles/voyager/${ZOOM}/${x}/${y}.png`;
const ZOOM = 16;

/** Posição em "pixels do mundo" (Web Mercator) no zoom dado. */
function mundo({ lat, lng }: PontoGeo, z = ZOOM) {
  const n = TILE * 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lng + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  };
}

export function MapaOSM({ centro, pontos = [], altura = 220 }: { centro: PontoGeo; pontos?: PontoGeo[]; altura?: number }) {
  const [largura, setLargura] = useState(0);
  const c = mundo(centro);
  // Canto superior esquerdo da área visível, em pixels do mundo.
  const x0 = c.x - largura / 2;
  const y0 = c.y - altura / 2;

  const tiles: { x: number; y: number }[] = [];
  if (largura) {
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + largura) / TILE); tx++) {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + altura) / TILE); ty++) tiles.push({ x: tx, y: ty });
    }
  }
  // Trajeto: no máximo ~150 pontos desenhados (amostra uniforme).
  const passo = Math.max(1, Math.ceil(pontos.length / 150));
  const trilha = pontos.filter((_, i) => i % passo === 0).map((p) => mundo(p));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)}
      style={{ height: altura, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E8EFE9' }}>
      {tiles.map((t) => (
        <Image
          key={`${t.x}-${t.y}`}
          source={{ uri: urlTile(t.x, t.y), headers: HEADERS }}
          style={{ position: 'absolute', width: TILE, height: TILE, left: t.x * TILE - x0, top: t.y * TILE - y0 }}
        />
      ))}
      {trilha.map((p, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: p.x - x0 - 3, top: p.y - y0 - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: cores.primaria, opacity: 0.75 }}
        />
      ))}
      {largura > 0 && (
        <View
          style={{
            position: 'absolute',
            left: largura / 2 - 11,
            top: altura / 2 - 11,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: cores.primaria,
            borderWidth: 4,
            borderColor: '#fff',
            shadowColor: '#000',
            shadowOpacity: 0.3,
            shadowRadius: 4,
            elevation: 4,
          }}
        />
      )}
      <Text style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 10, color: '#333', backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 4 }}>
        © OpenStreetMap © CARTO
      </Text>
    </View>
  );
}
