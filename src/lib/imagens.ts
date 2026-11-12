import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

import { notify } from './notify';

export type OrigemImagem = 'camera' | 'galeria';

/** Câmera ou galeria → JPEG reduzido em data URI. Null se cancelado ou sem permissão. */
export async function escolherImagem(
  origem: OrigemImagem,
  {
    largura,
    qualidade,
    quadrado,
    aspecto,
  }: {
    largura: number;
    qualidade: number;
    /** Recorte 1:1 (fotos de perfil). */
    quadrado?: boolean;
    /** Recorte em outro formato, [largura, altura] (ex.: [16, 10] na foto do carro). */
    aspecto?: [number, number];
  },
) {
  const permissao =
    origem === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permissao.granted) {
    notify(
      'Permissão necessária',
      origem === 'camera'
        ? 'Permita o acesso à câmera nas configurações do celular.'
        : 'Permita o acesso às fotos nas configurações do celular.',
    );
    return null;
  }
  // Com recorte, o editor do celular deixa a pessoa ajustar o enquadramento antes de usar a foto.
  const formato: [number, number] | null = quadrado ? [1, 1] : (aspecto ?? null);
  const opcoes: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 1, allowsEditing: !!formato, aspect: formato ?? [1, 1] };
  const r = origem === 'camera' ? await ImagePicker.launchCameraAsync(opcoes) : await ImagePicker.launchImageLibraryAsync(opcoes);
  const asset = r.canceled ? null : r.assets?.[0];
  if (!asset) return null;

  let ctx = ImageManipulator.manipulate(asset.uri);
  if (formato) {
    // O editor nativo já recorta no formato, mas o seletor da web não tem editor: corta no centro.
    const [fl, fa] = formato;
    const w = Math.min(asset.width, (asset.height * fl) / fa);
    const h = (w * fa) / fl;
    ctx = ctx
      .crop({ originX: (asset.width - w) / 2, originY: (asset.height - h) / 2, width: w, height: h })
      .resize({ width: largura, height: Math.round((largura * fa) / fl) });
  } else if (asset.width > largura) {
    ctx = ctx.resize({ width: largura });
  }
  const img = await ctx.renderAsync();
  const salvo = await img.saveAsync({ format: SaveFormat.JPEG, compress: qualidade, base64: true });
  return `data:image/jpeg;base64,${salvo.base64}`;
}

/** Foto de perfil/pet: pequena o bastante para caber no documento (regras: 200 KB). */
export const FOTO_PERFIL = { largura: 480, qualidade: 0.7, quadrado: true };

/** Foto do carro do motorista: paisagem 16:10, com recorte ajustável, dentro dos 200 KB. */
export const FOTO_VEICULO = { largura: 720, qualidade: 0.6, aspecto: [16, 10] as [number, number] };

/** Foto de destaque do pet (topo do perfil): maior, ainda dentro dos 200 KB. */
export const FOTO_PET = { largura: 720, qualidade: 0.7, quadrado: true };

/** "Tirar foto / Escolher da galeria" (na web vai direto ao seletor de arquivos, que oferece os dois no celular). */
export function perguntarOrigem(titulo: string): Promise<OrigemImagem | null> {
  if (Platform.OS === 'web') return Promise.resolve('galeria');
  return new Promise((resolve) =>
    Alert.alert(titulo, undefined, [
      { text: 'Tirar foto', onPress: () => resolve('camera') },
      { text: 'Escolher da galeria', onPress: () => resolve('galeria') },
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(null) },
    ]),
  );
}
