import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CapaAjustavel } from '@/components/capa-ajustavel';
import { ItemAvaliacao, ResumoAvaliacoes } from '@/components/lista-avaliacoes';
import { Botao, Carregando, Nota, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { abrirNoMapa } from '@/lib/mapas';
import { notify } from '@/lib/notify';
import { watchPetShops } from '@/lib/api';
import { MAX_SERVICOS_PETSHOP, brl, ehProprio, lerServicosParam, nomeServico, precoServicos, servicosQueExcluem } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { lojaPausada, servicosDaLoja, watchAvaliacoesLoja } from '@/lib/lojas';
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

  const cor = cores.azul;
  const claro = cores.azulClaro;

  return (
    <Tela
      rodape={
        soVer ? undefined : (
          <View style={{ gap: 8 }}>
            {marcados.length > 0 && (
              <Text style={{ color: cores.textoSuave, fontSize: 13, textAlign: 'center' }} numberOfLines={1}>
                {marcados.map((s) => nomeServico(s, shop.nomesProprios)).join(' + ')}
              </Text>
            )}
            <Botao
              titulo={
                marcados.length
                  ? `Agendar ${marcados.length > 1 ? `${marcados.length} serviços` : 'serviço'} · ${brl(total)}`
                  : 'Escolha um serviço acima'
              }
              cor={cor}
              desabilitado={!marcados.length}
              onPress={() => router.push({ pathname: '/solicitar/petshop', params: { shop: shop.id, servico: marcados.join(',') } })}
            />
          </View>
        )
      }>
      {shop.foto ? (
        <CapaAjustavel uri={shop.foto} ajuste={shop.fotoAjuste} altura={170} />
      ) : (
        <LinearGradient colors={[claro, '#CFE0FA']} style={{ height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="storefront" size={72} color={cor} />
        </LinearGradient>
      )}

      {/* Nome, nota e dados da loja num cartão que sobe um pouco sobre a capa. */}
      <View
        style={{
          gap: 12,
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
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>
            {shop.nome}
          </Text>
          {shop.avaliacoes ? (
            <Nota nota={shop.avaliacao} total={shop.avaliacoes} />
          ) : (
            <View style={{ alignSelf: 'flex-start', backgroundColor: claro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text style={{ color: cor, fontSize: 12, fontWeight: '700' }}>Novo no Petrilha</Text>
            </View>
          )}
        </View>

        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 12 }}>
          <LinhaInfo
            icone="location"
            cor={cor}
            fundo={claro}
            titulo="Endereço"
            texto={shop.endereco}
            acao={{ rotulo: 'Como chegar', onPress: () => abrirNoMapa(shop.endereco) }}
          />
          {shop.horario ? <LinhaInfo icone="time" cor={cor} fundo={claro} titulo="Horário" texto={shop.horario} /> : null}
        </View>

        {shop.descricao ? <Text style={{ color: cores.texto, lineHeight: 21, fontSize: 14 }}>{shop.descricao}</Text> : null}
      </View>

      {lojaPausada(shop) && (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: cores.avisoClaro, borderRadius: 14, padding: 12 }}>
          <Ionicons name="pause-circle" size={22} color={cores.aviso} />
          <Text style={{ flex: 1, color: cores.texto, fontSize: 13, lineHeight: 18 }}>
            {shop.pausaMotivo ? `${shop.pausaMotivo}. ` : ''}A loja volta a receber agendamentos em{' '}
            {shop.pausadoAte!.toDate().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.
          </Text>
        </View>
      )}

      {/* Serviços: cada um num bloco grande e fácil de tocar. */}
      <View style={{ gap: 2 }}>
        <Subtitulo>Serviços</Subtitulo>
        <Texto suave tamanho={13}>
          {soVer ? 'Preços cobrados direto na loja.' : `Toque para escolher. Dá para juntar até ${MAX_SERVICOS_PETSHOP} na mesma ida.`}
        </Texto>
      </View>
      <View style={{ gap: 10 }}>
        {servicos.map(([tipo, preco]) => {
          const ativo = marcados.includes(tipo);
          const nome = nomeServico(tipo, shop.nomesProprios);
          return (
            <Pressable
              key={tipo}
              onPress={() => alternar(tipo)}
              disabled={soVer}
              accessibilityRole={soVer ? 'text' : 'checkbox'}
              accessibilityState={soVer ? undefined : { checked: ativo }}
              accessibilityLabel={`${nome}, ${brl(preco)}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 64,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: ativo ? cor : cores.borda,
                backgroundColor: ativo ? claro : '#fff',
                opacity: pressed ? 0.85 : 1,
              })}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: ativo ? cor : claro, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={ehProprio(tipo) ? 'star-outline' : iconeServico[tipo]} size={20} color={ativo ? '#fff' : cor} />
              </View>
              <Text style={{ flex: 1, fontSize: 16, color: cores.texto, fontWeight: ativo ? '800' : '600' }}>{nome}</Text>
              <Text style={{ fontWeight: '800', fontSize: 16, color: ativo ? cor : cores.texto }}>{brl(preco)}</Text>
              {!soVer && (
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    borderWidth: 2,
                    borderColor: ativo ? cor : cores.borda,
                    backgroundColor: ativo ? cor : '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {ativo && <Ionicons name="checkmark" size={16} color="#fff" />}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Como funciona o pagamento, em vez de um parágrafo solto. */}
      <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 12 }}>
        <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>Como funciona</Text>
        <LinhaInfo icone="card" cor={cor} fundo={claro} titulo="Serviço pago na loja" texto="Você acerta banho, tosa e afins direto com o pet shop." />
        <LinhaInfo icone="car" cor={cor} fundo={claro} titulo="Leva quem você quiser" texto="Leve o pet você mesmo ou chame um motorista do Petrilha para a ida e a volta." />
      </View>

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
            <Pressable onPress={() => setVerTodas(true)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 10 }}>
              <Text style={{ color: cor, fontWeight: '700' }}>Ver todas as {avaliacoes.length} avaliações</Text>
            </Pressable>
          )}
        </View>
      )}
    </Tela>
  );
}

/** Linha de informação com ícone em círculo, título curto e texto; ação opcional à direita. */
function LinhaInfo({
  icone,
  cor,
  fundo,
  titulo,
  texto,
  acao,
}: {
  icone: NomeIcone;
  cor: string;
  fundo: string;
  titulo: string;
  texto: string;
  acao?: { rotulo: string; onPress: () => void };
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>{titulo}</Text>
        <Text style={{ fontSize: 14, color: cores.texto, fontWeight: '600' }}>{texto}</Text>
      </View>
      {acao && (
        <Pressable onPress={acao.onPress} accessibilityRole="link" hitSlop={8} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: fundo }}>
          <Text style={{ color: cor, fontWeight: '700', fontSize: 13 }}>{acao.rotulo}</Text>
        </Pressable>
      )}
    </View>
  );
}
