import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { PetResumo } from '@/lib/types';

import { Cartao, cores, raio } from './ui';
import { FotoPet } from './visual';

const porteLabel = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' };
type IconeMCI = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Pílula com ícone: traço rápido do pet (porte, temperamento, castração). */
function Traco({ icone, texto }: { icone: IconeMCI; texto: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: cores.primariaClara,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}>
      <MaterialCommunityIcons name={icone} size={16} color={cores.primaria} />
      <Text style={{ color: cores.texto, fontWeight: '600', fontSize: 13 }}>{texto}</Text>
    </View>
  );
}

/** Título pequeno de seção dentro do cartão. */
function Rotulo({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 12, fontWeight: '800', color: cores.textoSuave, letterSpacing: 0.6 }}>{children}</Text>;
}

const Divisor = () => <View style={{ height: 1, backgroundColor: cores.borda }} />;

/** Destaque amarelo: o que o prestador precisa saber antes de aceitar. */
function Alerta({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, backgroundColor: cores.avisoClaro, borderRadius: raio.m, padding: 12 }}>
      <Ionicons name="alert-circle" size={20} color={cores.aviso} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '700', color: cores.texto }}>{titulo}</Text>
        <Text style={{ color: cores.texto, lineHeight: 20 }}>{texto}</Text>
      </View>
    </View>
  );
}

export interface LocalPedido {
  rotulo: string;
  texto: string;
  acao: string;
  onPress: () => void;
}

/**
 * Prestador: tudo sobre o pet num cartão só, na ordem em que ele decide aceitar —
 * quem é o pet, onde é, se exige cuidado especial e a saúde.
 */
export function CartaoPetPedido({
  pet,
  outros = [],
  local,
  recadoTutor,
  extra,
  embutido,
}: {
  pet: PetResumo;
  outros?: (PetResumo & { observacoes?: string })[];
  local?: LocalPedido | null;
  recadoTutor?: string;
  extra?: ReactNode;
  /** Dentro de outro cartão (ex.: o do tutor no pedido): sem moldura, com uma linha separando. */
  embutido?: boolean;
}) {
  const alertas = [
    pet.necessidadesEspeciais ? { titulo: 'Necessidades especiais', texto: pet.necessidadesEspeciais } : null,
    pet.observacoes ? { titulo: 'Sobre o pet', texto: pet.observacoes } : null,
    recadoTutor ? { titulo: 'Recado do tutor', texto: recadoTutor } : null,
  ].filter((a): a is { titulo: string; texto: string } => !!a);

  const Moldura = embutido ? View : Cartao;
  return (
    <Moldura style={embutido ? { gap: 14, borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 14, marginTop: 4 } : { gap: 14 }}>
      {/* Quem é */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <FotoPet foto={pet.foto} especie={pet.especie} tamanho={64} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 14 }}>
            {pet.raca} · {pet.pesoKg} kg
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Traco icone="ruler" texto={`Porte ${porteLabel[pet.porte].toLowerCase()}`} />
        {pet.temperamento ? <Traco icone="emoticon-happy-outline" texto={pet.temperamento} /> : null}
        <Traco icone="paw" texto={pet.castrado ? 'Castrado' : 'Não castrado'} />
      </View>

      {/* Outros pets do mesmo pedido */}
      {outros.map((o) => (
        <View key={o.nome} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: cores.fundo, borderRadius: raio.m, padding: 10 }}>
          <FotoPet foto={o.foto} especie={o.especie} tamanho={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: cores.texto }}>+ {o.nome}</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>
              {o.raca} · {o.pesoKg} kg{o.temperamento ? ` · ${o.temperamento}` : ''}
            </Text>
            {o.observacoes ? <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{o.observacoes}</Text> : null}
          </View>
        </View>
      ))}

      {/* Onde */}
      {local && (
        <>
          <Divisor />
          <Pressable
            onPress={local.onPress}
            accessibilityRole="link"
            accessibilityLabel={`${local.rotulo}: ${local.texto}. ${local.acao}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="location" size={20} color={cores.primaria} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Rotulo>{local.rotulo}</Rotulo>
              <Text style={{ color: cores.texto, fontSize: 16, fontWeight: '600' }}>{local.texto}</Text>
              <Text style={{ color: cores.primaria, fontSize: 13, fontWeight: '700' }}>{local.acao}</Text>
            </View>
            <Ionicons name="navigate-outline" size={22} color={cores.primaria} />
          </Pressable>
        </>
      )}

      {/* Atenção (só aparece se houver) */}
      {alertas.length > 0 && (
        <>
          <Divisor />
          <View style={{ gap: 8 }}>
            {alertas.map((a) => (
              <Alerta key={a.titulo} titulo={a.titulo} texto={a.texto} />
            ))}
          </View>
        </>
      )}

      {/* Saúde */}
      <Divisor />
      <View style={{ gap: 8 }}>
        <Rotulo>VACINAS</Rotulo>
        {pet.vacinas.length === 0 ? (
          <Text style={{ color: cores.textoSuave }}>Nenhuma informada</Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {pet.vacinas.map((v) => (
              <View
                key={v}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderWidth: 1,
                  borderColor: cores.borda,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}>
                <Ionicons name="checkmark-circle" size={16} color={cores.sucesso} />
                <Text style={{ color: cores.texto, fontSize: 13 }}>{v}</Text>
              </View>
            ))}
          </View>
        )}
        {alertas.length === 0 && <Text style={{ color: cores.textoSuave, fontSize: 13 }}>Sem necessidades especiais nem observações.</Text>}
      </View>

      {extra}
    </Moldura>
  );
}
