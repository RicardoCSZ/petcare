import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Image, PanResponder, Platform, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';

import type { PontoGeo } from '@/lib/geo';

import { cores } from './ui';

/**
 * Mapa leve com dados do OpenStreetMap montado com as imagens dos quadrados (tiles), sem módulo
 * nativo. Mostra o trajeto (linha), o ponto de partida e a posição atual.
 * Por padrão enquadra o trajeto inteiro e acompanha a posição; dá para arrastar e mudar o zoom,
 * e o botão de mira volta ao enquadramento automático.
 * Tiles da CARTO: o tile.openstreetmap.org bloqueia apps ("Access blocked") pela política de uso.
 * Desde 25/09/2026 a CARTO exige chave (EXPO_PUBLIC_CARTO_KEY; grátis até 1 milhão de quadros por
 * mês em uso comercial) e sem ela devolve quadros com "API KEY REQUIRED": sem chave, não carrega.
 */

const TILE = 256;
const CHAVE = process.env.EXPO_PUBLIC_CARTO_KEY ?? '';
// Navegadores não deixam definir User-Agent (mandam a origem da página).
const HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'Petrilha/1.0 (app)' };
const urlTile = (z: number, x: number, y: number) => `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png?key=${encodeURIComponent(CHAVE)}`;
const ZOOM_MIN = 12;
const ZOOM_MAX = 18;
/** Zoom mais próximo usado no enquadramento automático (trajeto curto não vira um borrão de rua). */
const ZOOM_AUTO_MAX = 17;
const MARGEM = 36;
const MAX_PONTOS_DESENHO = 300;

/** Posição em "pixels do mundo" (Web Mercator) no zoom dado. */
function mundo({ lat, lng }: PontoGeo, z: number) {
  const n = TILE * 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lng + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  };
}

/** Maior zoom em que o trajeto e a posição cabem na área visível (com margem). */
function enquadrar(pontos: PontoGeo[], largura: number, altura: number) {
  for (let z = ZOOM_AUTO_MAX; z > ZOOM_MIN; z--) {
    const ps = pontos.map((p) => mundo(p, z));
    const xs = ps.map((p) => p.x);
    const ys = ps.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) <= largura - 2 * MARGEM && Math.max(...ys) - Math.min(...ys) <= altura - 2 * MARGEM) return z;
  }
  return ZOOM_MIN;
}

export function MapaOSM({
  centro,
  pontos = [],
  altura = 260,
  semPosicao = false,
}: {
  centro: PontoGeo;
  pontos?: PontoGeo[];
  altura?: number;
  /** Ainda sem GPS: o centro é só a região do tutor (casinha no lugar do marcador ao vivo). */
  semPosicao?: boolean;
}) {
  const [largura, setLargura] = useState(0);
  // null = automático (enquadra tudo e acompanha); número = zoom escolhido pela pessoa.
  const [zoomManual, setZoomManual] = useState<number | null>(null);
  // Arrasto em pixels de tela: o confirmado e o do gesto em curso.
  const [desloc, setDesloc] = useState({ x: 0, y: 0 });
  const [gesto, setGesto] = useState({ x: 0, y: 0 });

  const todos = useMemo(() => [...pontos, centro], [pontos, centro]);
  const zAuto = largura ? enquadrar(todos, largura, altura) : 16;
  const z = zoomManual ?? zAuto;
  const manual = zoomManual != null || desloc.x !== 0 || desloc.y !== 0;

  // Centro da vista: meio do trajeto + posição (automático), menos o arrasto.
  const ps = todos.map((p) => mundo(p, z));
  const meioX = (Math.min(...ps.map((p) => p.x)) + Math.max(...ps.map((p) => p.x))) / 2;
  const meioY = (Math.min(...ps.map((p) => p.y)) + Math.max(...ps.map((p) => p.y))) / 2;
  const x0 = meioX - desloc.x - gesto.x - largura / 2;
  const y0 = meioY - desloc.y - gesto.y - altura / 2;
  const tela = (p: PontoGeo) => {
    const m = mundo(p, z);
    return { x: m.x - x0, y: m.y - y0 };
  };

  const [arrasto] = useState(() =>
    PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => setGesto({ x: g.dx, y: g.dy }),
        onPanResponderRelease: (_, g) => {
          setDesloc((d) => ({ x: d.x + g.dx, y: d.y + g.dy }));
          setGesto({ x: 0, y: 0 });
        },
        onPanResponderTerminate: () => setGesto({ x: 0, y: 0 }),
      }),
  );

  function mudarZoom(passo: number) {
    const novo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + passo));
    if (novo === z) return;
    // Mantém o mesmo ponto no meio da tela: o arrasto escala junto com o zoom.
    const f = 2 ** (novo - z);
    setDesloc((d) => ({ x: d.x * f, y: d.y * f }));
    setZoomManual(novo);
  }

  function recentralizar() {
    setZoomManual(null);
    setDesloc({ x: 0, y: 0 });
  }

  const tiles: { x: number; y: number }[] = [];
  if (largura && CHAVE) {
    const max = 2 ** z;
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + largura) / TILE); tx++) {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + altura) / TILE); ty++) {
        if (ty >= 0 && ty < max) tiles.push({ x: tx, y: ty });
      }
    }
  }

  // Trajeto como linha contínua: segmentos entre pontos seguidos (amostra uniforme se for longo).
  const passo = Math.max(1, Math.ceil(pontos.length / MAX_PONTOS_DESENHO));
  const amostra = pontos.filter((_, i) => i % passo === 0 || i === pontos.length - 1);
  const trilha = largura ? [...amostra, centro].map(tela) : [];
  const segmentos = trilha.slice(1).map((b, i) => {
    const a = trilha[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return { a, b, comp: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) };
  });
  const inicio = largura && pontos.length ? tela(pontos[0]) : null;
  const atual = largura ? tela(centro) : null;

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)}
      {...arrasto.panHandlers}
      style={{ height: altura, borderRadius: 16, overflow: 'hidden', backgroundColor: '#EFE9E1' }}>
      {tiles.map((t) => {
        const n = 2 ** z;
        const xx = ((t.x % n) + n) % n;
        return (
          <Image
            key={`${z}-${t.x}-${t.y}`}
            source={{ uri: urlTile(z, xx, t.y), headers: HEADERS }}
            style={{ position: 'absolute', width: TILE, height: TILE, left: t.x * TILE - x0, top: t.y * TILE - y0 }}
          />
        );
      })}

      {segmentos.map((s, i) =>
        s.comp < 0.5 ? null : (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (s.a.x + s.b.x) / 2 - s.comp / 2,
              top: (s.a.y + s.b.y) / 2 - 2.5,
              width: s.comp,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: cores.primaria,
              transform: [{ rotate: `${s.ang}rad` }],
            }}
          />
        ),
      )}

      {inicio && pontos.length > 1 && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: inicio.x - 7, top: inicio.y - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: cores.sucesso, borderWidth: 3, borderColor: '#fff' }}
        />
      )}

      {atual && semPosicao && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: atual.x - 18, top: atual.y - 18, width: 36, height: 36, borderRadius: 18, backgroundColor: cores.primaria, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 4 }}>
          <Ionicons name="home" size={17} color="#fff" />
        </View>
      )}
      {atual && !semPosicao && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: atual.x - 11,
            top: atual.y - 11,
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

      {/* Controles: zoom e voltar ao enquadramento automático */}
      <View style={{ position: 'absolute', right: 8, top: 8, gap: 6 }}>
        <BotaoMapa icone="add" rotulo="Aproximar" onPress={() => mudarZoom(1)} />
        <BotaoMapa icone="remove" rotulo="Afastar" onPress={() => mudarZoom(-1)} />
        <BotaoMapa icone={manual ? 'locate' : 'locate-outline'} rotulo="Mostrar trajeto inteiro" onPress={recentralizar} destaque={manual} />
      </View>

      {pontos.length > 1 && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cores.sucesso }} />
          <Text style={{ fontSize: 11, color: cores.texto }}>início</Text>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cores.primaria, marginLeft: 6 }} />
          <Text style={{ fontSize: 11, color: cores.texto }}>agora</Text>
        </View>
      )}

      {CHAVE ? (
        <Text style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 10, color: '#333', backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 4 }}>
          © OpenStreetMap contributors, © CARTO
        </Text>
      ) : (
        <Text style={{ position: 'absolute', left: 0, right: 0, top: 12, textAlign: 'center', fontSize: 12, color: cores.textoSuave }}>Fundo do mapa indisponível</Text>
      )}
    </View>
  );
}

function BotaoMapa({ icone, rotulo, onPress, destaque }: { icone: keyof typeof Ionicons.glyphMap; rotulo: string; onPress: () => void; destaque?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 3,
        elevation: 2,
      })}>
      <Ionicons name={icone} size={20} color={destaque ? cores.primaria : cores.texto} />
    </Pressable>
  );
}
