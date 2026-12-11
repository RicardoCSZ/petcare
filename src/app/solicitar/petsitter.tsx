import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BannerServico } from '@/components/banner-servico';
import { FormSolicitacao } from '@/components/form-solicitacao';
import { SeletorRotina } from '@/components/seletor-rotina';
import { Rotulo, cores } from '@/components/ui';
import { ROTINA_PADRAO } from '@/lib/diario';
import { MAX_DIARIAS, textoDiarias } from '@/lib/format';
import { lerModelo } from '@/lib/repetir';
import type { Entrega } from '@/lib/types';

const tarefas = [
  { icone: 'home-outline', titulo: 'Fica na casa do cuidador' },
  { icone: 'restaurant-outline', titulo: 'Comida, água e passeios' },
  { icone: 'medkit-outline', titulo: 'Remédio, se autorizado' },
  { icone: 'checkbox-outline', titulo: 'Rotina marcada todo dia' },
  { icone: 'camera-outline', titulo: 'Fotos e atualizações' },
  { icone: 'shield-checkmark-outline', titulo: 'Cuidador verificado' },
] as const;

// O pet sempre fica na casa do cuidador; aqui o tutor escolhe só quem faz o trajeto.
const ENTREGAS: { valor: Entrega; icone: keyof typeof Ionicons.glyphMap; titulo: string; desc: string }[] = [
  {
    valor: 'tutor',
    icone: 'walk-outline',
    titulo: 'Eu deixo e busco na casa do cuidador',
    desc: 'Você leva o pet até a casa do cuidador e busca no fim. O endereço é liberado no aceite.',
  },
  {
    valor: 'cuidador',
    icone: 'car-outline',
    titulo: 'O cuidador busca e devolve na minha casa',
    desc: 'O cuidador busca o pet na sua casa e traz de volta no fim.',
  },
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
            <Rotulo>Como o pet chega até o cuidador?</Rotulo>
            <Text style={{ fontSize: 13, color: cores.textoSuave, lineHeight: 18 }}>
              O pet fica hospedado na casa do cuidador. Aqui você escolhe só quem faz o trajeto.
            </Text>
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
                    <Text style={{ fontWeight: '700', color: cores.texto }}>{e.titulo}</Text>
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
          <BannerServico
            tipo="petsitter"
            titulo="Hospedagem"
            descricao="Seu pet na casa de um cuidador de confiança enquanto você está fora."
            itens={tarefas}
          />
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
