import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface PontoGeo {
  lat: number;
  lng: number;
}

/** Coordenada do endereço de busca do pet; `precisa: false` = só o bairro foi achado. */
export interface LocalServico extends PontoGeo {
  precisa: boolean;
}

/**
 * Endereço → coordenada pelo OpenStreetMap (Nominatim), como no CareLink. O plano gratuito aceita
 * ~1 consulta por segundo: suficiente para uma por pedido; trocar por geocodificador pago ao escalar.
 */
async function buscar(q: string): Promise<PontoGeo | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`;
    // Navegadores não deixam definir User-Agent (mandam a origem da página).
    const headers: Record<string, string> = Platform.OS === 'web' ? {} : { 'User-Agent': 'Petrilha/1.0 (app)' };
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), 5000);
    const res = await fetch(url, { headers, signal: controle.signal }).finally(() => clearTimeout(prazo));
    if (!res.ok) return null;
    const [achado] = await res.json();
    return achado ? { lat: Number(achado.lat), lng: Number(achado.lon) } : null;
  } catch {
    return null;
  }
}

/**
 * Centro do bairro (ou da cidade) do perfil. Precisão de bairro de propósito: perfis são lidos por
 * todos os usuários, então nunca guardamos posição de rua neles.
 */
export async function localizarBairro(bairro: string, cidade: string, uf: string): Promise<PontoGeo | null> {
  const tentativas = [bairro && `${bairro}, ${cidade}, ${uf}`, cidade && `${cidade}, ${uf}`].filter(Boolean) as string[];
  for (const q of tentativas) {
    const p = await buscar(q);
    if (p) return { lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 };
  }
  return null;
}

/** Endereço completo; se não achar, o centro do bairro (menos preciso). */
export async function localizarEndereco(endereco: string, bairro: string): Promise<LocalServico | null> {
  const exato = endereco.trim() ? await buscar(endereco) : null;
  if (exato) return { ...exato, precisa: true };
  const aprox = bairro.trim() ? await buscar(bairro) : null;
  return aprox ? { ...aprox, precisa: false } : null;
}

/** Posição atual (pede permissão na hora); null se negada ou indisponível. */
export async function posicaoAtual(): Promise<(PontoGeo & { precisao: number | null }) | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude, precisao: pos.coords.accuracy ?? null };
  } catch {
    return null;
  }
}

/** Distância em km (haversine). */
export function distanciaKm(a: PontoGeo, b: PontoGeo) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const formatarDistancia = (m: number) =>
  m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0).replace('.', ',')} km`;
