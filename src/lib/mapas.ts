import { Linking, Platform } from 'react-native';

/** Abre o endereço no app de mapas do aparelho (Apple Maps no iPhone, Google Maps nos demais). */
export function abrirNoMapa(endereco: string) {
  const q = encodeURIComponent(endereco);
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
  return Linking.openURL(url);
}
