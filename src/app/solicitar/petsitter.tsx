import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { SeletorRotina } from '@/components/seletor-rotina';
import { Cartao, ItemIcone, Texto, cores } from '@/components/ui';
import { ROTINA_PADRAO } from '@/lib/diario';
import { lerModelo } from '@/lib/repetir';

const tarefas = [
  { icone: 'home-outline', titulo: 'Visitas na sua residência' },
  { icone: 'restaurant-outline', titulo: 'Alimentação e água' },
  { icone: 'sparkles-outline', titulo: 'Limpeza da caixa de areia' },
  { icone: 'medkit-outline', titulo: 'Medicação (se autorizado)' },
  { icone: 'checkbox-outline', titulo: 'Diário com a rotina marcada item a item' },
  { icone: 'camera-outline', titulo: 'Fotos e atualizações' },
] as const;

/** Tela 11 — Pet sitter: apresentação + formulário. */
export default function SolicitarPetSitter() {
  // "Pedir de novo" volta com a rotina do pedido anterior.
  const [rotina, setRotina] = useState<string[]>(() => lerModelo('petsitter')?.rotina ?? ROTINA_PADRAO);
  return (
    <FormSolicitacao
      tipo="petsitter"
      botao="Solicitar cuidador"
      rotina={rotina}
      extra={<SeletorRotina valor={rotina} onChange={setRotina} />}
      topo={
        <>
          <Texto suave>Cuide do seu pet na sua ausência.</Texto>
          <LinearGradient
            colors={[cores.roxoClaro, '#E2D6FA']}
            style={{ height: 140, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
            <MaterialCommunityIcons name="cat" size={72} color={cores.roxo} />
            <MaterialCommunityIcons name="home-heart" size={56} color={cores.roxo} />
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
