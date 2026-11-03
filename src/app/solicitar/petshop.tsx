import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { FotoAjustada } from '@/components/foto-ajustavel';
import { Carregando, Cartao, Linha, Nota, Tela, Texto, cores } from '@/components/ui';
import { watchPetShops } from '@/lib/api';
import { brl, lerServicosParam, precoServicos, textoServicosPetShop } from '@/lib/format';
import { useWatch } from '@/lib/hooks';

/**
 * Levar ao Pet Shop. Sem parâmetros: lista de pet shops (cada um abre a tela 16).
 * Com ?shop=…&servico=banho,unhas (vindo da tela 16): formulário do transporte.
 */
export default function SolicitarPetShop() {
  const { shop, servico } = useLocalSearchParams<{ shop?: string; servico?: string }>();
  const petShops = useWatch(watchPetShops, []);
  if (!petShops) return <Carregando />;

  const escolhido = petShops.find((s) => s.id === shop);
  const servicos = lerServicosParam(servico);
  const preco = escolhido && servicos.length ? precoServicos(escolhido.servicos, servicos) : null;

  if (escolhido && servicos.length && preco != null) {
    return (
      <FormSolicitacao
        tipo="transporte"
        petShop={{ id: escolhido.id, servicos, preco }}
        topo={
          <Cartao onPress={() => router.back()}>
            <Linha>
              <View style={{ flex: 1 }}>
                <Texto negrito>{escolhido.nome}</Texto>
                <Texto suave tamanho={13}>
                  {textoServicosPetShop(servicos)} · {brl(preco)} (pago no local)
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
            {s.foto ? (
              <View style={{ width: 52, height: 52, borderRadius: 14, overflow: 'hidden' }} accessibilityLabel={`Foto de ${s.nome}`}>
                <FotoAjustada uri={s.foto} ajuste={s.fotoAjuste} />
              </View>
            ) : (
              <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="storefront" size={26} color={cores.azul} />
              </View>
            )}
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
