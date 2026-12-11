import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';

import { abrirNoMapa } from '@/lib/mapas';
import { notificar } from '@/lib/notificacoes';
import { confirm, notify } from '@/lib/notify';
import type { Pedido } from '@/lib/types';

import { Cartao, cores, type NomeIcone } from './ui';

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

/** Linha de ação: ícone em círculo, título, explicação curta e seta. */
function Acao({ icone, titulo, sub, onPress, carregando }: { icone: NomeIcone; titulo: string; sub: string; onPress: () => void; carregando?: boolean }) {
  return (
    <Pressable
      onPress={carregando ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${sub}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed || carregando ? 0.6 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.perigoClaro, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={20} color={cores.perigo} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }}>{carregando ? 'Enviando…' : titulo}</Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}

/** Botão compacto de ligação (SAMU / polícia). */
function Ligar({ numero, rotulo }: { numero: string; rotulo: string }) {
  return (
    <Pressable
      onPress={() => Linking.openURL(`tel:${numero}`)}
      accessibilityRole="button"
      accessibilityLabel={`Ligar para ${rotulo}, ${numero}`}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderRadius: 999,
        paddingVertical: 10,
        backgroundColor: cores.perigoClaro,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Ionicons name="call" size={16} color={cores.perigo} />
      <Text style={{ color: cores.perigo, fontWeight: '700' }}>
        {rotulo} {numero}
      </Text>
    </Pressable>
  );
}

const Divisor = () => <View style={{ height: 1, backgroundColor: cores.borda, marginLeft: 52 }} />;

/**
 * Emergência durante o serviço — só para quem está com o pet (prestador): veterinário 24 h perto,
 * avisar o tutor com a localização, compartilhar a localização, SAMU e polícia. Fica recolhida
 * numa linha discreta até ser aberta.
 */
export function Emergencia({ pedido, souPrestador }: { pedido: Pedido; souPrestador: boolean; souTutor?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [avisando, setAvisando] = useState(false);
  if (!souPrestador || !EM_SERVICO.includes(pedido.status)) return null;

  const pet = pedido.pet.nome;
  const tutor = pedido.tutorNome.split(' ')[0];

  async function avisarTutor() {
    if (!(await confirm('Emergência', `Avisar ${tutor} agora, com a sua localização?`, 'Avisar'))) return;
    setAvisando(true);
    const link = await linkLocalizacao();
    await notificar(
      pedido.tutorId,
      'problema',
      {
        titulo: `🚨 Emergência com ${pet}`,
        corpo: `${pedido.prestadorNome.split(' ')[0]} pediu ajuda durante o serviço.${link ? ` Localização: ${link}` : ''} Ligue agora.`,
        url: `/pedido/${pedido.id}`,
      },
      { pedidoId: pedido.id },
      { familia: true },
    );
    setAvisando(false);
    notify('Aviso enviado', `${tutor} recebeu a notificação. Se for grave, ligue também.`);
  }

  async function compartilhar() {
    const link = await linkLocalizacao();
    if (!link) return notify('Localização', 'Permita o acesso à localização para compartilhar.');
    await Share.share({ message: `Emergência no serviço com ${pet} (Petrilha). Estou aqui: ${link}` }).catch(() => {});
  }

  return (
    <Cartao style={{ paddingVertical: aberto ? 14 : 10, borderColor: aberto ? cores.perigo : cores.borda }}>
      <Pressable
        onPress={() => setAberto((a) => !a)}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: cores.perigoClaro, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="medkit" size={16} color={cores.perigo} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', color: cores.texto }}>Precisa de ajuda?</Text>
          {!aberto && <Text style={{ color: cores.textoSuave, fontSize: 12 }}>Veterinário 24 h, avisar o tutor e emergência</Text>}
        </View>
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={20} color={cores.textoSuave} />
      </Pressable>

      {aberto && (
        <View style={{ marginTop: 6 }}>
          <Acao icone="medkit-outline" titulo="Veterinário 24 h perto" sub="Abre o mapa com clínicas de plantão" onPress={() => abrirNoMapa('veterinário 24 horas')} />
          <Divisor />
          <Acao icone="megaphone-outline" titulo={`Avisar ${tutor}`} sub="Notificação com a sua localização" onPress={avisarTutor} carregando={avisando} />
          <Divisor />
          <Acao icone="share-social-outline" titulo="Enviar minha localização" sub="Por WhatsApp, SMS ou outro app" onPress={compartilhar} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Ligar numero="192" rotulo="SAMU" />
            <Ligar numero="190" rotulo="Polícia" />
          </View>
          <Text style={{ color: cores.textoSuave, fontSize: 12, marginTop: 10, lineHeight: 17 }}>
            Pet ferido ou passando mal: leve a um veterinário de plantão e avise o tutor. Risco a pessoas: ligue 192 ou 190.
          </Text>
        </View>
      )}
    </Cartao>
  );
}
