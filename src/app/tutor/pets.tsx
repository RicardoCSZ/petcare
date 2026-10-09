import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { tituloPedido } from '@/components/cartao-pedido';
import { FotoAjustada } from '@/components/foto-ajustavel';
import { Botao, Carregando, Tela, cores, raio, type NomeIcone } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchMeusPets, watchPedidosTutor } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import { limparModelo } from '@/lib/repetir';
import type { Pedido, Pet } from '@/lib/types';

const PORTE: Record<Pet['porte'], string> = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' };
const ICONE_ESPECIE = { cachorro: 'dog', gato: 'cat', outro: 'paw' } as const;

/** "hoje", "ontem", "há 5 dias", "em 3 dias"… */
function relativo(d: Date, agora: number) {
  const dias = Math.round((d.getTime() - agora) / 86_400_000);
  if (dias === 0) return 'hoje';
  if (dias === -1) return 'ontem';
  if (dias === 1) return 'amanhã';
  return dias < 0 ? `há ${-dias} dias` : `em ${dias} dias`;
}

/** Aba Meus Pets: um cartão grande por pet, com foto, ficha resumida e último serviço. */
export default function Pets() {
  const { user } = useAuth();
  const pets = useWatch(watchMeusPets, user ? [user.uid] : null);
  const pedidos = useWatch(watchPedidosTutor, user ? [user.uid] : null);
  if (!pets) return <Carregando />;

  if (pets.length === 0) {
    return (
      <Tela>
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 40, paddingHorizontal: 12 }}>
          <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialCommunityIcons name="dog" size={60} color={cores.primaria} />
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: cores.texto }}>Cadastre seu primeiro pet</Text>
          <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>
            Com a ficha do pet, o prestador já sabe o porte, o temperamento e as vacinas antes de chegar.
          </Text>
          <Botao titulo="Cadastrar pet" icone={<Ionicons name="add" size={20} color="#fff" />} onPress={() => router.push('/pet/novo')} />
        </View>
      </Tela>
    );
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: cores.textoSuave }}>
          {pets.length} {pets.length === 1 ? 'pet cadastrado' : 'pets cadastrados'}
        </Text>
        <Pressable
          onPress={() => router.push('/pet/novo')}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primariaClara, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Ionicons name="add" size={16} color={cores.primaria} />
          <Text style={{ color: cores.primaria, fontWeight: '800' }}>Adicionar</Text>
        </Pressable>
      </View>

      {pets.map((pet) => (
        <CartaoPetGrande key={pet.id} pet={pet} pedidos={pedidos ?? []} />
      ))}

      <Pressable
        onPress={() => router.push('/pet/novo')}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 18,
          borderRadius: raio.xg,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: cores.borda,
          backgroundColor: pressed ? cores.primariaClara : 'transparent',
        })}>
        <Ionicons name="add-circle-outline" size={22} color={cores.primaria} />
        <Text style={{ color: cores.primaria, fontWeight: '800' }}>Cadastrar outro pet</Text>
      </Pressable>
    </Tela>
  );
}

function CartaoPetGrande({ pet, pedidos }: { pet: Pet; pedidos: Pedido[] }) {
  const [agora] = useState(() => Date.now());
  const doPet = pedidos.filter((p) => p.petId === pet.id || p.outrosPetIds?.includes(pet.id));
  const ultimo = doPet.find((p) => p.status === 'concluido');
  const proximo = [...doPet]
    .filter((p) => ['aguardando', 'aceito'].includes(p.status) && p.agendadoPara.toMillis() > agora)
    .sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis())[0];
  const idade = pet.idadeAnos ? `${pet.idadeAnos} ${pet.idadeAnos === 1 ? 'ano' : 'anos'}` : 'Filhote';
  const femea = pet.sexo === 'femea';

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.xg, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
      {/* Foto em destaque */}
      <Pressable onPress={() => router.push(`/pet/${pet.id}`)} accessibilityRole="button" accessibilityLabel={`Perfil de ${pet.nome}`} style={{ height: 180 }}>
        {pet.foto ? (
          <FotoAjustada uri={pet.foto} ajuste={pet.fotoAjuste} />
        ) : (
          <LinearGradient colors={[cores.primariaClara, '#CFE9DE']} style={{ flex: 1, alignItems: 'center', paddingTop: 22 }}>
            <MaterialCommunityIcons name={ICONE_ESPECIE[pet.especie]} size={78} color={cores.primaria} />
            <View style={{ position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Ionicons name="camera" size={13} color={cores.primaria} />
              <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 12 }}>Adicionar foto</Text>
            </View>
          </LinearGradient>
        )}
        {pet.foto ? <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} /> : null}
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: pet.foto ? '#fff' : cores.texto, fontSize: 24, fontWeight: '800' }} numberOfLines={1}>
                {pet.nome}
              </Text>
              <Ionicons name={femea ? 'female' : 'male'} size={18} color={pet.foto ? (femea ? '#FFB3D9' : '#B3D4FF') : femea ? '#E0559B' : cores.azul} />
            </View>
            <Text style={{ color: pet.foto ? 'rgba(255,255,255,0.92)' : cores.textoSuave }} numberOfLines={1}>
              {pet.raca} · {idade} · {pet.pesoKg} kg
            </Text>
          </View>
          {pet.vacinas.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
              <Ionicons name="shield-checkmark" size={13} color={cores.primaria} />
              <Text style={{ color: cores.primaria, fontWeight: '800', fontSize: 12 }}>
                {pet.vacinas.length} {pet.vacinas.length === 1 ? 'vacina' : 'vacinas'}
              </Text>
            </View>
          )}
        </View>
      </Pressable>

      <View style={{ padding: 14, gap: 12 }}>
        {/* Ficha resumida */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Etiqueta icone="resize-outline" texto={`Porte ${PORTE[pet.porte].toLowerCase()}`} />
          {pet.temperamento ? <Etiqueta icone="happy-outline" texto={pet.temperamento} /> : null}
          <Etiqueta icone={pet.castrado ? 'checkmark-circle-outline' : 'ellipse-outline'} texto={pet.castrado ? 'Castrado' : 'Não castrado'} />
          {pet.necessidadesEspeciais ? <Etiqueta icone="medkit-outline" texto="Cuidados especiais" cor={cores.aviso} fundo={cores.avisoClaro} /> : null}
        </View>

        {/* Último / próximo serviço */}
        {(proximo || ultimo) && (
          <Pressable
            onPress={() => router.push(`/pedido/${(proximo ?? ultimo)!.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.fundo, borderRadius: raio.m, padding: 10 }}>
            <Ionicons name={proximo ? 'calendar' : 'time'} size={18} color={proximo ? cores.azul : cores.textoSuave} />
            <Text style={{ flex: 1, color: cores.texto, fontSize: 13 }} numberOfLines={1}>
              <Text style={{ fontWeight: '700' }}>{proximo ? 'Próximo: ' : 'Último: '}</Text>
              {tituloPedido((proximo ?? ultimo)!)} · {relativo((proximo ?? ultimo)!.agendadoPara.toDate(), agora)}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
          </Pressable>
        )}

        {/* Ações */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Acao icone="document-text-outline" texto="Ver ficha" onPress={() => router.push(`/pet/${pet.id}`)} />
          <Acao
            icone={pet.especie === 'cachorro' ? 'walk' : 'home'}
            texto={pet.especie === 'cachorro' ? 'Pedir passeio' : 'Pedir pet sitter'}
            destaque
            onPress={() => {
              limparModelo();
              router.push(pet.especie === 'cachorro' ? '/solicitar/passeio' : '/solicitar/petsitter');
            }}
          />
        </View>
      </View>
    </View>
  );
}

function Etiqueta({ icone, texto, cor = cores.primaria, fundo = cores.primariaClara }: { icone: NomeIcone; texto: string; cor?: string; fundo?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: fundo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Ionicons name={icone} size={14} color={cor} />
      <Text style={{ color: cor, fontWeight: '600', fontSize: 13 }}>{texto}</Text>
    </View>
  );
}

function Acao({ icone, texto, onPress, destaque }: { icone: NomeIcone; texto: string; onPress: () => void; destaque?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 11,
        borderRadius: 999,
        borderWidth: destaque ? 0 : 1,
        borderColor: cores.primaria,
        backgroundColor: destaque ? cores.primaria : '#fff',
        opacity: pressed ? 0.85 : 1,
      })}>
      <Ionicons name={icone} size={17} color={destaque ? '#fff' : cores.primaria} />
      <Text style={{ color: destaque ? '#fff' : cores.primaria, fontWeight: '800' }}>{texto}</Text>
    </Pressable>
  );
}
