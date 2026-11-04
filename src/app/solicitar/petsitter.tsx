import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { IconePetSitterAnimado } from '@/components/icone-petsitter';
import { SeletorRotina } from '@/components/seletor-rotina';
import { Cartao, ItemIcone, Rotulo, Texto, cores } from '@/components/ui';
import { ROTINA_PADRAO } from '@/lib/diario';
import { MAX_DIARIAS, entregaLabel, textoDiarias } from '@/lib/format';
import { lerModelo } from '@/lib/repetir';
import type { Entrega } from '@/lib/types';

const tarefas = [
  { icone: 'home-outline', titulo: 'Seu pet fica na casa do cuidador' },
  { icone: 'restaurant-outline', titulo: 'Alimentação, água e passeios' },
  { icone: 'medkit-outline', titulo: 'Medicação (se autorizado)' },
  { icone: 'checkbox-outline', titulo: 'Rotina marcada item a item, todo dia' },
  { icone: 'camera-outline', titulo: 'Fotos e atualizações' },
] as const;

const ENTREGAS: { valor: Entrega; icone: keyof typeof Ionicons.glyphMap; desc: string }[] = [
  { valor: 'tutor', icone: 'walk-outline', desc: 'Você leva o pet até a casa do cuidador e busca no fim. O endereço é liberado no aceite.' },
  { valor: 'cuidador', icone: 'car-outline', desc: 'O cuidador busca o pet na sua casa e devolve no fim (check-in e check-out no seu endereço).' },
];

/** Tela 11 — Hospedagem: o pet fica na casa do cuidador, por diárias. */
export default function SolicitarHospedagem() {
  const modelo = lerModelo('petsitter');
  // "Pedir de novo" volta com a rotina do pedido anterior.
  const [rotina, setRotina] = useState<string[]>(() => modelo?.rotina ?? ROTINA_PADRAO);
  const [diarias, setDiarias] = useState(1);
  const [entrega, setEntrega] = useState<Entrega>('tutor');

  return (
    <FormSolicitacao
      tipo="petsitter"
      botao="Escolher cuidador"
      duracaoMin={diarias * 1440}
      rotina={rotina}
      entrega={entrega}
      extra={
        <>
          <View style={{ gap: 8 }}>
            <Rotulo>Quantas diárias?</Rotulo>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <BotaoPasso icone="remove" rotulo="Menos uma diária" desativado={diarias <= 1} onPress={() => setDiarias((d) => d - 1)} />
              <View style={{ alignItems: 'center', minWidth: 90 }}>
                <Text style={{ fontSize: 26, fontWeight: '800', color: cores.texto }}>{diarias}</Text>
                <Text style={{ fontSize: 12, color: cores.textoSuave }}>{textoDiarias(diarias).replace(/^\d+ /, '')} de 24 h</Text>
              </View>
              <BotaoPasso icone="add" rotulo="Mais uma diária" desativado={diarias >= MAX_DIARIAS} onPress={() => setDiarias((d) => d + 1)} />
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Rotulo>Quem leva o pet?</Rotulo>
            {ENTREGAS.map((e) => {
              const ativo = entrega === e.valor;
              return (
                <Pressable
                  key={e.valor}
                  onPress={() => setEntrega(e.valor)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativo }}
                  style={{
                    flexDirection: 'row',
                    gap: 12,
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: ativo ? cores.roxo : cores.borda,
                    backgroundColor: ativo ? cores.roxoClaro : '#fff',
                  }}>
                  <Ionicons name={e.icone} size={24} color={ativo ? cores.roxo : cores.textoSuave} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: cores.texto }}>{entregaLabel[e.valor]}</Text>
                    <Text style={{ fontSize: 13, color: cores.textoSuave, lineHeight: 18 }}>{e.desc}</Text>
                  </View>
                  <Ionicons name={ativo ? 'radio-button-on' : 'radio-button-off'} size={22} color={ativo ? cores.roxo : cores.textoSuave} />
                </Pressable>
              );
            })}
          </View>
          <SeletorRotina valor={rotina} onChange={setRotina} />
        </>
      }
      topo={
        <>
          <Texto suave>Seu pet hospedado na casa de um cuidador de confiança enquanto você está fora.</Texto>
          {/* Mesmo ícone animado do cartão da tela inicial, em tamanho grande. */}
          <LinearGradient
            colors={[cores.roxoClaro, '#E2D6FA']}
            style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
            <IconePetSitterAnimado tamanho={124} cor={cores.roxo} />
          </LinearGradient>
          <Cartao style={{ gap: 12 }}>
            {tarefas.map((t) => (
              <ItemIcone key={t.titulo} icone={t.icone} titulo={t.titulo} cor={cores.roxo} />
            ))}
          </Cartao>
          <View style={{ height: 4 }} />
        </>
      }
    />
  );
}

function BotaoPasso({ icone, rotulo, desativado, onPress }: { icone: 'add' | 'remove'; rotulo: string; desativado: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 1.5,
        borderColor: cores.roxo,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: desativado ? 0.35 : 1,
      }}>
      <Ionicons name={icone} size={22} color={cores.roxo} />
    </Pressable>
  );
}
