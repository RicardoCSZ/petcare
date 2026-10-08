import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { formatarDistancia } from '@/lib/geo';
import { useWatch } from '@/lib/hooks';
import { iniciarRastreio, kmPercorridos, rastreavel, watchRastro } from '@/lib/rastreio';
import type { Pedido } from '@/lib/types';

import { MapaIlustrativo } from './mapa-ilustrativo';
import { MapaOSM } from './mapa-osm';
import { Texto, cores } from './ui';

/** Segundos desde um horário, atualizando a cada 10 s. */
function useSegundosDesde(ms?: number) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 10_000);
    return () => clearInterval(i);
  }, []);
  return ms ? Math.max(0, Math.round((agora - ms) / 1000)) : null;
}

const haQuanto = (s: number) => (s < 60 ? `há ${s} s` : `há ${Math.round(s / 60)} min`);

/**
 * Tutor: mapa com a posição do prestador e o trajeto. Prestador: o mesmo mapa e, enquanto a tela
 * está aberta, o envio da posição.
 */
export function MapaAoVivo({ pedido, souPrestador }: { pedido: Pedido; souPrestador: boolean }) {
  const rastro = useWatch(watchRastro, [pedido.id]);
  const [erro, setErro] = useState<'permissao' | 'falha' | null>(null);
  const ativo = rastreavel(pedido);
  const pontosRef = useRef(rastro?.pontos ?? []);
  pontosRef.current = rastro?.pontos ?? pontosRef.current;
  const carregou = rastro !== undefined;

  useEffect(() => {
    if (!souPrestador || !ativo || !carregou) return;
    let parar = () => {};
    let cancelado = false;
    iniciarRastreio(pedido.id, pontosRef.current, setErro).then((p) => (cancelado ? p() : (parar = p)));
    return () => {
      cancelado = true;
      parar();
    };
  }, [souPrestador, ativo, carregou, pedido.id]);

  const seg = useSegundosDesde(rastro?.em?.toMillis());
  if (!ativo && !rastro) return null;

  return (
    <View style={{ gap: 8 }}>
      {rastro ? <MapaOSM centro={rastro} pontos={rastro.pontos} /> : <MapaIlustrativo />}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <Ionicons name={erro ? 'alert-circle' : 'location'} size={18} color={erro ? cores.aviso : cores.primaria} />
        <View style={{ flex: 1 }}>
          <Texto negrito tamanho={14}>
            {souPrestador
              ? erro === 'permissao'
                ? 'Permita a localização para o tutor acompanhar'
                : ativo
                  ? 'Compartilhando sua localização com o tutor'
                  : 'Trajeto do serviço'
              : ativo
                ? 'Localização em tempo real'
                : 'Trajeto do serviço'}
          </Texto>
          <Texto suave tamanho={13}>
            {rastro
              ? `${formatarDistancia(kmPercorridos(rastro.pontos) * 1000)} percorridos${ativo && seg != null ? ` · atualizado ${haQuanto(seg)}` : ''}`
              : souPrestador
                ? 'Mantenha esta tela aberta durante o serviço.'
                : `Aguardando a localização de ${pedido.prestadorNome.split(' ')[0]}.`}
          </Texto>
        </View>
      </View>
    </View>
  );
}
