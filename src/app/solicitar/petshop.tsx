import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FormSolicitacao } from '@/components/form-solicitacao';
import { FotoAjustada } from '@/components/foto-ajustavel';
import { Carregando, Cartao, Linha, Tela, Texto, cores, raio } from '@/components/ui';
import { abertoAgora } from '@/lib/agenda';
import { watchPetShops } from '@/lib/api';
import { brl, lerServicosParam, precoServicos, servicoPetShopLabel, textoServicosPetShop } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { SERVICOS_LOJA } from '@/lib/lojas';
import type { PetShop } from '@/lib/types';

/**
 * Levar ao Pet Shop. Sem parâmetros: lista de pet shops (cada um abre a tela 16).
 * Com ?shop=…&servico=banho,unhas (vindo da tela 16): formulário do transporte.
 */
export default function SolicitarPetShop() {
  const { shop, servico } = useLocalSearchParams<{ shop?: string; servico?: string }>();
  const petShops = useWatch(watchPetShops, []);
  const [agora] = useState(() => new Date());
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
        <CartaoPetShop key={s.id} loja={s} agora={agora} />
      ))}
    </Tela>
  );
}

/** "Pinheiros · São Paulo/SP"; lojas antigas (sem partes) caem no endereço inteiro. */
function local(s: PetShop) {
  const cidade = s.cidade ? `${s.cidade}${s.uf ? `/${s.uf}` : ''}` : '';
  return [s.bairro, cidade].filter(Boolean).join(' · ') || s.endereco;
}

function CartaoPetShop({ loja: s, agora }: { loja: PetShop; agora: Date }) {
  const oferecidos = SERVICOS_LOJA.filter((x) => s.servicos[x] != null);
  const menor = oferecidos.length ? Math.min(...oferecidos.map((x) => s.servicos[x]!)) : null;
  const aberto = abertoAgora(s.semana, agora);
  const visiveis = oferecidos.slice(0, 3);

  return (
    <Pressable
      onPress={() => router.push(`/petshop/${s.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${s.nome}, ver serviços`}
      style={({ pressed }) => ({
        backgroundColor: cores.cartao,
        borderRadius: raio.g,
        borderWidth: 1,
        borderColor: cores.borda,
        overflow: 'hidden',
        opacity: pressed ? 0.85 : 1,
      })}>
      <View style={{ height: 120, backgroundColor: cores.azulClaro, alignItems: 'center', justifyContent: 'center' }}>
        {s.foto ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel={`Foto de ${s.nome}`}>
            <FotoAjustada uri={s.foto} ajuste={s.fotoAjuste} />
          </View>
        ) : (
          <Ionicons name="storefront" size={44} color={cores.azul} style={{ opacity: 0.8 }} />
        )}
        {aberto != null && (
          <View
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: 'rgba(255,255,255,0.94)',
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: 999,
            }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: aberto ? cores.sucesso : cores.perigo }} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: aberto ? cores.sucesso : cores.perigo }}>{aberto ? 'Aberto agora' : 'Fechado'}</Text>
          </View>
        )}
        <View
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: 'rgba(255,255,255,0.94)',
            paddingHorizontal: 9,
            paddingVertical: 4,
            borderRadius: 999,
          }}>
          {s.avaliacoes ? (
            <>
              <Ionicons name="star" size={12} color={cores.estrela} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: cores.texto }}>{s.avaliacao.toFixed(1).replace('.', ',')}</Text>
              <Text style={{ fontSize: 12, color: cores.textoSuave }}>({s.avaliacoes})</Text>
            </>
          ) : (
            <Text style={{ fontSize: 12, fontWeight: '700', color: cores.primaria }}>Novo</Text>
          )}
        </View>
      </View>

      <View style={{ padding: 14, gap: 8 }}>
        <View style={{ gap: 3 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
            {s.nome}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="location-outline" size={14} color={cores.textoSuave} />
            <Text style={{ flex: 1, fontSize: 13, color: cores.textoSuave }} numberOfLines={1}>
              {local(s)}
            </Text>
          </View>
        </View>

        {visiveis.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {visiveis.map((x) => (
              <View key={x} style={{ backgroundColor: cores.fundo, borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ fontSize: 12, color: cores.texto }}>
                  {servicoPetShopLabel[x].emoji} {servicoPetShopLabel[x].titulo}
                </Text>
              </View>
            ))}
            {oferecidos.length > visiveis.length && (
              <View style={{ borderRadius: 999, paddingHorizontal: 6, paddingVertical: 3 }}>
                <Text style={{ fontSize: 12, color: cores.textoSuave, fontWeight: '600' }}>+{oferecidos.length - visiveis.length}</Text>
              </View>
            )}
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 10, marginTop: 2 }}>
          <Text style={{ flex: 1, fontSize: 13, color: cores.textoSuave }}>
            {menor != null ? (
              <>
                a partir de <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{brl(menor)}</Text>
              </>
            ) : (
              'Sem serviços cadastrados'
            )}
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '700', color: cores.primaria }}>Ver serviços</Text>
          <Ionicons name="chevron-forward" size={16} color={cores.primaria} />
        </View>
      </View>
    </Pressable>
  );
}
