import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CapaAjustavel } from '@/components/capa-ajustavel';
import { ItemAvaliacao, ResumoAvaliacoes } from '@/components/lista-avaliacoes';
import { Botao, Carregando, Nota, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { notify } from '@/lib/notify';
import { watchPetShops } from '@/lib/api';
import { MAX_SERVICOS_PETSHOP, brl, ehProprio, lerServicosParam, nomeServico, precoServicos, servicosQueExcluem } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { servicosDaLoja, watchAvaliacoesLoja } from '@/lib/lojas';
import type { ServicoFixo, ServicoPetShop } from '@/lib/types';

const iconeServico: Record<ServicoFixo, NomeIcone> = {
  banho: 'water-outline',
  tosa: 'cut-outline',
  banho_tosa: 'cut-outline',
  veterinario: 'medkit-outline',
  unhas: 'hand-left-outline',
  higiene: 'happy-outline',
};

/** Tela 16 — Pet shop e serviços. */
export default function DetalhePetShop() {
  const { id, servico, ver } = useLocalSearchParams<{ id: string; servico?: string; ver?: string }>();
  // Aberta a partir de um pedido: só os detalhes da loja, sem agendar de novo.
  const soVer = ver === '1';
  const petShops = useWatch(watchPetShops, []);
  const avaliacoes = useWatch(watchAvaliacoesLoja, id ? [id] : null);
  const [verTodas, setVerTodas] = useState(false);
  // Vários serviços no mesmo transporte; a ordem de escolha é mantida (o primeiro é o principal).
  const [escolhidos, setEscolhidos] = useState<ServicoPetShop[]>(() => lerServicosParam(servico));

  if (!petShops) return <Carregando />;
  const shop = petShops.find((s) => s.id === id);
  if (!shop) return <Tela><Texto>Pet shop não encontrado.</Texto></Tela>;

  const servicos = servicosDaLoja(shop).map((s) => [s, shop.servicos[s]!] as const);
  const marcados = escolhidos.filter((s) => shop.servicos[s] != null);
  const total = precoServicos(shop.servicos, marcados) ?? 0;

  function alternar(tipo: ServicoPetShop) {
    if (marcados.includes(tipo)) return setEscolhidos(marcados.filter((s) => s !== tipo));
    if (marcados.length >= MAX_SERVICOS_PETSHOP) return notify('Limite de serviços', `Escolha até ${MAX_SERVICOS_PETSHOP} serviços por transporte.`);
    // "Banho + Tosa" substitui banho e tosa avulsos (e vice-versa).
    const excluir = servicosQueExcluem[tipo] ?? [];
    setEscolhidos([...marcados.filter((s) => !excluir.includes(s)), tipo]);
  }

  return (
    <Tela
      rodape={
        soVer ? undefined : (
        <Botao
          titulo={
            marcados.length
              ? `Agendar ${marcados.length > 1 ? `${marcados.length} serviços` : 'serviço'} · ${brl(total)}`
              : 'Escolha os serviços'
          }
          desabilitado={!marcados.length}
          onPress={() => router.push({ pathname: '/solicitar/petshop', params: { shop: shop.id, servico: marcados.join(',') } })}
        />
        )
      }>
      {shop.foto ? (
        <CapaAjustavel uri={shop.foto} ajuste={shop.fotoAjuste} altura={170} />
      ) : (
        <LinearGradient colors={[cores.azulClaro, '#CFE0FA']} style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="storefront" size={72} color={cores.azul} />
        </LinearGradient>
      )}
      {/* Nome e dados da loja num cartão que sobe um pouco sobre a capa. */}
      <View
        style={{
          gap: 4,
          marginTop: -48,
          marginHorizontal: 12,
          backgroundColor: '#fff',
          borderRadius: 18,
          borderWidth: 1,
          borderColor: cores.borda,
          padding: 16,
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>{shop.nome}</Text>
        {shop.avaliacoes ? <Nota nota={shop.avaliacao} total={shop.avaliacoes} /> : <Texto suave tamanho={13}>Novo no PetCare · sem avaliações ainda</Texto>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="location-outline" size={14} color={cores.textoSuave} />
          <Texto suave tamanho={13}>
            {shop.endereco}
          </Texto>
        </View>
        {shop.horario ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="time-outline" size={14} color={cores.textoSuave} />
            <Texto suave tamanho={13}>
              {shop.horario}
            </Texto>
          </View>
        ) : null}
        {shop.descricao ? (
          <Text style={{ color: cores.texto, lineHeight: 20, marginTop: 4 }}>{shop.descricao}</Text>
        ) : null}
      </View>

      <View style={{ gap: 2 }}>
        <Subtitulo>Serviços</Subtitulo>
        <Texto suave tamanho={13}>
          {soVer ? 'Preços cobrados direto na loja.' : 'Marque um ou mais para o pet fazer na mesma ida.'}
        </Texto>
      </View>
      <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda }}>
        {servicos.map(([tipo, preco], i) => {
          const ativo = marcados.includes(tipo);
          return (
            <Pressable
              key={tipo}
              onPress={() => alternar(tipo)}
              disabled={soVer}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ativo }}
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
              <Ionicons name={ehProprio(tipo) ? 'star-outline' : iconeServico[tipo]} size={22} color={cores.primaria} />
              <Text style={{ flex: 1, fontSize: 15, color: cores.texto, fontWeight: ativo ? '700' : '500' }}>{nomeServico(tipo, shop.nomesProprios)}</Text>
              <Text style={{ fontWeight: '700', color: cores.texto }}>{brl(preco)}</Text>
              {!soVer && <Ionicons name={ativo ? 'checkbox' : 'square-outline'} size={22} color={ativo ? cores.primaria : cores.textoSuave} />}
            </Pressable>
          );
        })}
      </View>
      <Texto suave tamanho={13}>
        O serviço do pet shop é pago no local. Você pode levar o pet ou chamar um motorista do PetCare (o transporte é pago direto a ele).
      </Texto>

      {avaliacoes && avaliacoes.length > 0 && (
        <View style={{ gap: 8 }}>
          <Subtitulo>Avaliações dos tutores</Subtitulo>
          <ResumoAvaliacoes media={shop.avaliacao} reviews={avaliacoes} />
          <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 14 }}>
            {(verTodas ? avaliacoes : avaliacoes.slice(0, 3)).map((r, i) => (
              <View key={r.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda }}>
                <ItemAvaliacao r={r} />
              </View>
            ))}
          </View>
          {avaliacoes.length > 3 && !verTodas && (
            <Pressable onPress={() => setVerTodas(true)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 6 }}>
              <Text style={{ color: cores.primaria, fontWeight: '700' }}>Ver todas as {avaliacoes.length} avaliações</Text>
            </Pressable>
          )}
        </View>
      )}
    </Tela>
  );
}
