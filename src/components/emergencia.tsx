import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';

import { abrirNoMapa } from '@/lib/mapas';
import { notificar } from '@/lib/notificacoes';
import { confirm, notify } from '@/lib/notify';
import type { Pedido } from '@/lib/types';

import { Cartao, Subtitulo, Texto, cores, raio, type NomeIcone } from './ui';

const EM_SERVICO = ['a_caminho', 'em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando'];

/** Localização atual como link de mapa (null sem permissão). */
async function linkLocalizacao() {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
  } catch {
    return null;
  }
}

function Acao({ icone, titulo, onPress, cor = cores.perigo }: { icone: NomeIcone; titulo: string; onPress: () => void; cor?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderWidth: 1.5,
        borderColor: cor,
        borderRadius: raio.m,
        padding: 12,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Ionicons name={icone} size={20} color={cor} />
      <Text style={{ color: cor, fontWeight: '700', flex: 1 }}>{titulo}</Text>
    </Pressable>
  );
}

/**
 * Emergência durante o serviço (tutor e prestador): SAMU/polícia, veterinário 24 h perto, avisar a
 * outra parte com a localização e compartilhar a localização com quem quiser.
 */
export function Emergencia({ pedido, souPrestador, souTutor }: { pedido: Pedido; souPrestador: boolean; souTutor: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [avisando, setAvisando] = useState(false);
  if (!EM_SERVICO.includes(pedido.status) || (!souPrestador && !souTutor)) return null;

  const pet = pedido.pet.nome;
  const outroUid = souPrestador ? pedido.tutorId : pedido.prestadorId;
  const outroNome = (souPrestador ? pedido.tutorNome : pedido.prestadorNome).split(' ')[0];

  async function avisarOutro() {
    if (!(await confirm('Emergência', `Avisar ${outroNome} agora, com a sua localização?`, 'Avisar'))) return;
    setAvisando(true);
    const link = await linkLocalizacao();
    await notificar(
      outroUid,
      'problema',
      {
        titulo: `🚨 Emergência com ${pet}`,
        corpo: `${souPrestador ? pedido.prestadorNome.split(' ')[0] : pedido.tutorNome.split(' ')[0]} pediu ajuda durante o serviço.${link ? ` Localização: ${link}` : ''} Ligue agora.`,
        url: `/pedido/${pedido.id}`,
      },
      { pedidoId: pedido.id },
      { familia: souPrestador },
    );
    setAvisando(false);
    notify('Aviso enviado', `${outroNome} recebeu a notificação. Se for grave, ligue também.`);
  }

  async function compartilhar() {
    const link = await linkLocalizacao();
    if (!link) return notify('Localização', 'Permita o acesso à localização para compartilhar.');
    await Share.share({ message: `Emergência no serviço com ${pet} (PetCare). Estou aqui: ${link}` }).catch(() => {});
  }

  return (
    <Cartao style={{ gap: 10, borderColor: cores.perigo, borderWidth: aberto ? 1.5 : 1 }}>
      <Pressable onPress={() => setAberto((a) => !a)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="warning" size={22} color={cores.perigo} />
        <View style={{ flex: 1 }}>
          <Subtitulo>Emergência</Subtitulo>
        </View>
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={20} color={cores.textoSuave} />
      </Pressable>
      {aberto && (
        <>
          <Texto suave tamanho={13}>
            Pet ferido ou passando mal: vá a um veterinário de plantão e avise o tutor. Risco a pessoas: ligue 192 ou 190.
          </Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Acao icone="medkit-outline" titulo="Veterinário 24 h perto" onPress={() => abrirNoMapa('veterinário 24 horas')} />
            <Acao icone="megaphone-outline" titulo={avisando ? 'Avisando…' : `Avisar ${outroNome}`} onPress={avisando ? () => {} : avisarOutro} />
            <Acao icone="share-social-outline" titulo="Enviar localização" onPress={compartilhar} cor={cores.primaria} />
            <Acao icone="call-outline" titulo="SAMU 192" onPress={() => Linking.openURL('tel:192')} />
            <Acao icone="shield-outline" titulo="Polícia 190" onPress={() => Linking.openURL('tel:190')} />
          </View>
        </>
      )}
    </Cartao>
  );
}
