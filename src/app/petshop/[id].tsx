import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Botao, Carregando, Nota, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { watchPetShops } from '@/lib/api';
import { brl, servicoPetShopLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import type { ServicoPetShop } from '@/lib/types';

const iconeServico: Record<ServicoPetShop, NomeIcone> = {
  banho: 'water-outline',
  tosa: 'cut-outline',
  banho_tosa: 'cut-outline',
  veterinario: 'medkit-outline',
  unhas: 'hand-left-outline',
  higiene: 'happy-outline',
};

/** Tela 16 — Pet shop e serviços. */
export default function DetalhePetShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const petShops = useWatch(watchPetShops, []);
  const [servico, setServico] = useState<ServicoPetShop>();

  if (!petShops) return <Carregando />;
  const shop = petShops.find((s) => s.id === id);
  if (!shop) return <Tela><Texto>Pet shop não encontrado.</Texto></Tela>;

  const servicos = Object.entries(shop.servicos) as [ServicoPetShop, number][];

  return (
    <Tela
      rodape={
        <Botao
          titulo={servico ? 'Agendar serviço' : 'Escolha um serviço'}
          desabilitado={!servico}
          onPress={() => router.push({ pathname: '/solicitar/petshop', params: { shop: shop.id, servico: servico! } })}
        />
      }>
      <LinearGradient colors={[cores.azulClaro, '#CFE0FA']} style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="storefront" size={72} color={cores.azul} />
      </LinearGradient>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -40, paddingHorizontal: 8 }}>
        <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: cores.borda }}>
          <Ionicons name="paw" size={32} color={cores.perigo} />
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>{shop.nome}</Text>
        <Nota nota={shop.avaliacao} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="location-outline" size={14} color={cores.textoSuave} />
          <Texto suave tamanho={13}>
            {shop.endereco}
          </Texto>
        </View>
      </View>

      <Subtitulo>Serviços</Subtitulo>
      <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda }}>
        {servicos.map(([tipo, preco], i) => {
          const ativo = servico === tipo;
          return (
            <Pressable
              key={tipo}
              onPress={() => setServico(tipo)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: cores.borda,
                backgroundColor: ativo ? cores.primariaClara : undefined,
                borderRadius: ativo ? 12 : 0,
              }}>
              <Ionicons name={iconeServico[tipo]} size={22} color={cores.primaria} />
              <Text style={{ flex: 1, fontSize: 15, color: cores.texto, fontWeight: ativo ? '700' : '500' }}>{servicoPetShopLabel[tipo].titulo}</Text>
              <Text style={{ fontWeight: '700', color: cores.texto }}>{brl(preco)}</Text>
              <Ionicons name={ativo ? 'radio-button-on' : 'radio-button-off'} size={20} color={ativo ? cores.primaria : cores.textoSuave} />
            </Pressable>
          );
        })}
      </View>
      <Texto suave tamanho={13}>
        O serviço do pet shop é pago no local. O transporte (ida e volta) é cobrado pelo app.
      </Texto>
    </Tela>
  );
}
