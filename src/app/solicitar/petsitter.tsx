import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { Cartao, ItemIcone, Texto, cores } from '@/components/ui';

const tarefas = [
  { icone: 'home-outline', titulo: 'Visitas na sua residência' },
  { icone: 'restaurant-outline', titulo: 'Alimentação e água' },
  { icone: 'sparkles-outline', titulo: 'Limpeza da caixa de areia' },
  { icone: 'medkit-outline', titulo: 'Medicação (se autorizado)' },
  { icone: 'camera-outline', titulo: 'Fotos e atualizações' },
] as const;

/** Tela 11 — Pet sitter: apresentação + formulário. */
export default function SolicitarPetSitter() {
  return (
    <FormSolicitacao
      tipo="petsitter"
      botao="Solicitar cuidador"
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
