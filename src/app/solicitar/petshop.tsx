import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { Carregando, Cartao, Linha, Nota, Tela, Texto, cores } from '@/components/ui';
import { watchPetShops } from '@/lib/api';
import { brl, servicoPetShopLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import type { ServicoPetShop } from '@/lib/types';

/**
 * Levar ao Pet Shop. Sem parâmetros: lista de pet shops (cada um abre a tela 16).
 * Com ?shop=…&servico=… (vindo da tela 16): formulário do transporte.
 */
export default function SolicitarPetShop() {
  const { shop, servico } = useLocalSearchParams<{ shop?: string; servico?: ServicoPetShop }>();
  const petShops = useWatch(watchPetShops, []);
  if (!petShops) return <Carregando />;

  const escolhido = petShops.find((s) => s.id === shop);
  const preco = escolhido && servico ? escolhido.servicos[servico] : undefined;

  if (escolhido && servico && preco != null) {
    return (
      <FormSolicitacao
        tipo="transporte"
        petShop={{ id: escolhido.id, servico, preco }}
        topo={
          <Cartao onPress={() => router.back()}>
            <Linha>
              <View style={{ flex: 1 }}>
                <Texto negrito>{escolhido.nome}</Texto>
                <Texto suave tamanho={13}>
                  {servicoPetShopLabel[servico].titulo} · {brl(preco)} (pago no local)
                </Texto>
              </View>
              <Texto cor={cores.primaria} negrito>
                Trocar
              </Texto>
            </Linha>
          </Cartao>
        }
      />
    );
  }

  return (
    <Tela>
      <Texto suave>Escolha o pet shop. Um motorista pet busca seu pet, leva, espera o serviço e traz de volta.</Texto>
      {petShops.length === 0 && <Texto suave>Nenhum pet shop cadastrado ainda.</Texto>}
      {petShops.map((s) => (
        <Cartao key={s.id} onPress={() => router.push(`/petshop/${s.id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="storefront" size={26} color={cores.azul} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto negrito>{s.nome}</Texto>
              <Nota nota={s.avaliacao} />
              <Texto suave tamanho={13}>
                {s.endereco}
              </Texto>
            </View>
            <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
          </View>
        </Cartao>
      ))}
    </Tela>
  );
}
