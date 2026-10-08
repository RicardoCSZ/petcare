import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image, View } from 'react-native';

import type { Especie, StatusPedido, TipoServico } from '@/lib/types';

import { Selo, cores, type NomeIcone } from './ui';

/** Identidade visual de cada serviço (ícone e cores do mockup). */
export const visualServico: Record<TipoServico, { icone: NomeIcone; gradiente: [string, string]; cor: string; claro: string; rotulo: string }> = {
  passeio: { icone: 'walk', gradiente: ['#2E9A6E', '#1E7A5C'], cor: cores.primaria, claro: cores.primariaClara, rotulo: 'Passeador' },
  transporte: { icone: 'car', gradiente: ['#4C8DF0', '#2F6FDB'], cor: cores.azul, claro: cores.azulClaro, rotulo: 'Transporte Pet' },
  petsitter: { icone: 'home', gradiente: ['#9B6CF0', '#7C4DDB'], cor: cores.roxo, claro: cores.roxoClaro, rotulo: 'Pet Sitter' },
};

export function SelosServicos({ servicos }: { servicos: TipoServico[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {servicos.map((s) => (
        <Selo key={s} texto={visualServico[s].rotulo} cor={visualServico[s].cor} fundo={visualServico[s].claro} icone={visualServico[s].icone} />
      ))}
    </View>
  );
}

/** Foto do pet ou ícone da espécie. */
export function FotoPet({ foto, especie, tamanho = 56, raio }: { foto?: string | null; especie: Especie; tamanho?: number; raio?: number }) {
  const r = raio ?? tamanho / 2;
  if (foto) return <Image source={{ uri: foto }} style={{ width: tamanho, height: tamanho, borderRadius: r }} />;
  const icone = especie === 'gato' ? 'cat' : especie === 'cachorro' ? 'dog' : 'paw';
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: r, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name={icone} size={tamanho * 0.55} color={cores.primaria} />
    </View>
  );
}

export function SeloStatus({ status }: { status: StatusPedido }) {
  if (status === 'concluido') return <Selo texto="Concluído" />;
  if (status === 'cancelado' || status === 'recusado') return <Selo texto={status === 'cancelado' ? 'Cancelado' : 'Recusado'} cor={cores.perigo} fundo={cores.perigoClaro} />;
  if (status === 'expirado') return <Selo texto="Sem resposta" cor={cores.textoSuave} fundo="#EEF1F0" />;
  if (status === 'aguardando') return <Selo texto="Aguardando" cor={cores.textoSuave} fundo="#EEF1F0" />;
  return <Selo texto="Em andamento" cor={cores.aviso} fundo={cores.avisoClaro} />;
}
