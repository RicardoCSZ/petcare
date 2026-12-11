import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BannerServico } from '@/components/banner-servico';
import { FormLevarLoja } from '@/components/form-levar-loja';
import { FormSolicitacao } from '@/components/form-solicitacao';
import { FotoAjustada } from '@/components/foto-ajustavel';
import { Campo, Carregando, Cartao, Linha, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { abertoAgora } from '@/lib/agenda';
import { watchPetShops } from '@/lib/api';
import { brl, emojiServico, lerServicosParam, nomeServico, precoServicos, servicoPetShopLabel, textoServicosPetShop } from '@/lib/format';
import { distanciaKm, formatarDistancia } from '@/lib/geo';
import { useWatch } from '@/lib/hooks';
import { SERVICOS_LOJA, servicosDaLoja } from '@/lib/lojas';
import type { PetShop, ServicoPetShop } from '@/lib/types';

type Ordem = 'perto' | 'nota' | 'preco';

/** Sem acento e minúsculo, para a busca. */
const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Levar ao Pet Shop. Sem parâmetros: lista de pet shops (cada um abre a tela 16).
 * Com ?shop=…&servico=banho,unhas (vindo da tela 16): formulário do transporte.
 */
export default function SolicitarPetShop() {
  const { shop, servico } = useLocalSearchParams<{ shop?: string; servico?: string }>();
  const { perfil } = useAuth();
  const petShops = useWatch(watchPetShops, []);
  const [agora] = useState(() => new Date());
  const [busca, setBusca] = useState('');
  const [ordemEscolhida, setOrdem] = useState<Ordem | null>(null);
  const [soAbertos, setSoAbertos] = useState(false);
  const [filtroServicos, setFiltroServicos] = useState<ServicoPetShop[]>([]);
  // Quem leva o pet ao pet shop: o próprio tutor (agenda direto na loja) ou um motorista do app.
  const [quemLeva, setQuemLeva] = useState<'tutor' | 'motorista' | null>(null);
  if (!petShops) return <Carregando />;

  const escolhido = petShops.find((s) => s.id === shop);
  const servicos = lerServicosParam(servico);
  const preco = escolhido && servicos.length ? precoServicos(escolhido.servicos, servicos) : null;

  if (escolhido && servicos.length && preco != null) {
    const resumoLoja = (
      <Cartao onPress={() => router.back()}>
        <Linha>
          <View style={{ flex: 1 }}>
            <Texto negrito>{escolhido.nome}</Texto>
            <Texto suave tamanho={13}>
              {textoServicosPetShop(servicos, escolhido.nomesProprios)} · {brl(preco)} (pago no local)
            </Texto>
          </View>
          <Texto cor={cores.primaria} negrito>
            Trocar
          </Texto>
        </Linha>
      </Cartao>
    );
    if (!quemLeva) {
      return (
        <Tela>
          {resumoLoja}
          <Texto negrito>Quem leva o pet até a loja?</Texto>
          <OpcaoQuemLeva
            icone="walk-outline"
            titulo="Eu mesmo levo"
            texto="Você leva e busca o pet. O agendamento vai direto para a loja e fica confirmado na hora."
            onPress={() => setQuemLeva('tutor')}
          />
          <OpcaoQuemLeva
            icone="car-outline"
            titulo="Um motorista do Petrilha leva"
            texto="Um motorista busca o pet em casa, leva, espera o serviço e traz de volta. O transporte é pago a ele."
            onPress={() => setQuemLeva('motorista')}
          />
        </Tela>
      );
    }
    if (quemLeva === 'tutor') return <FormLevarLoja loja={escolhido} servicos={servicos} preco={preco} topo={resumoLoja} />;
    return (
      <FormSolicitacao
        tipo="transporte"
        petShop={{ id: escolhido.id, servicos, preco, semana: escolhido.semana, horario: escolhido.horario, pausadoAte: escolhido.pausadoAte, pausaMotivo: escolhido.pausaMotivo }}
        topo={resumoLoja}
      />
    );
  }

  // Distância do centro do bairro do tutor (perfil) até a loja; sem coordenada de um dos lados, sem distância.
  const km = (l: PetShop) => (perfil?.geo && l.geo ? distanciaKm(perfil.geo, l.geo) : null);
  const ordem: Ordem = ordemEscolhida ?? (perfil?.geo ? 'perto' : 'nota');
  // Com serviços marcados, o preço é a soma deles; sem, o serviço mais barato da loja.
  const precoDe = (l: PetShop) =>
    filtroServicos.length ? precoServicos(l.servicos, filtroServicos) : Math.min(...Object.values(l.servicos).map(Number));
  const termo = normalizar(busca.trim());
  const filtrados = petShops
    .filter((l) => !termo || normalizar(`${l.nome} ${l.bairro ?? ''} ${l.cidade ?? ''} ${l.endereco}`).includes(termo))
    .filter((l) => !soAbertos || abertoAgora(l.semana, agora) === true)
    .filter((l) => filtroServicos.every((x) => l.servicos[x] != null));
  const ultimo = (v: number | null) => v ?? Number.POSITIVE_INFINITY;
  const nota = (l: PetShop) => (l.avaliacoes ? l.avaliacao : 0);
  const lista = [...filtrados].sort((a, b) =>
    ordem === 'perto'
      ? ultimo(km(a)) - ultimo(km(b))
      : ordem === 'preco'
        ? ultimo(precoDe(a)) - ultimo(precoDe(b))
        : nota(b) - nota(a) || (b.avaliacoes ?? 0) - (a.avaliacoes ?? 0),
  );
  const temFiltro = !!termo || soAbertos || filtroServicos.length > 0;
  const limpar = () => {
    setBusca('');
    setSoAbertos(false);
    setFiltroServicos([]);
  };
  const alternarServico = (x: ServicoPetShop) => setFiltroServicos((f) => (f.includes(x) ? f.filter((y) => y !== x) : [...f, x]));

  return (
    <Tela>
      <Texto suave>Escolha o pet shop. Você mesmo leva o pet, ou um motorista do Petrilha busca, leva, espera o serviço e traz de volta.</Texto>
      <BannerServico tipo="transporte" />
      {petShops.length > 0 && (
        <>
          <Campo icone="search" value={busca} onChangeText={setBusca} placeholder="Buscar por nome ou bairro" autoCorrect={false} returnKeyType="search" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ flexGrow: 0 }}>
            <Pilula texto="Aberto agora" icone="time-outline" ativo={soAbertos} onPress={() => setSoAbertos((v) => !v)} />
            {SERVICOS_LOJA.map((x) => (
              <Pilula
                key={x}
                texto={`${servicoPetShopLabel[x].emoji} ${servicoPetShopLabel[x].titulo}`}
                ativo={filtroServicos.includes(x)}
                onPress={() => alternarServico(x)}
              />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 13, color: cores.textoSuave }}>Ordenar:</Text>
            {perfil?.geo ? <Pilula texto="Perto" pequena ativo={ordem === 'perto'} onPress={() => setOrdem('perto')} /> : null}
            <Pilula texto="Nota" pequena ativo={ordem === 'nota'} onPress={() => setOrdem('nota')} />
            <Pilula texto="Preço" pequena ativo={ordem === 'preco'} onPress={() => setOrdem('preco')} />
          </View>
          {temFiltro && lista.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, color: cores.textoSuave }}>
                {lista.length} de {petShops.length} pet shops
              </Text>
              <Pressable onPress={limpar} accessibilityRole="button" hitSlop={8}>
                <Text style={{ fontSize: 13, color: cores.primaria, fontWeight: '700' }}>Limpar filtros</Text>
              </Pressable>
            </View>
          )}
        </>
      )}
      {petShops.length === 0 && <Texto suave>Nenhum pet shop cadastrado ainda.</Texto>}
      {petShops.length > 0 && lista.length === 0 && (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
          <Ionicons name="search-outline" size={36} color={cores.textoSuave} />
          <Texto suave centro>
            Nenhum pet shop com esses filtros.
          </Texto>
          <Pressable onPress={limpar} accessibilityRole="button">
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Limpar filtros</Text>
          </Pressable>
        </View>
      )}
      {lista.map((l) => (
        <CartaoPetShop key={l.id} loja={l} agora={agora} km={km(l)} servicosFiltro={filtroServicos} />
      ))}
    </Tela>
  );
}

function OpcaoQuemLeva({ icone, titulo, texto, onPress }: { icone: keyof typeof Ionicons.glyphMap; titulo: string; texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        padding: 14,
        borderRadius: raio.g,
        borderWidth: 1.5,
        borderColor: cores.borda,
        backgroundColor: pressed ? cores.primariaClara : '#fff',
      })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={22} color={cores.primaria} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{titulo}</Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13, lineHeight: 18 }}>{texto}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
    </Pressable>
  );
}

function Pilula({
  texto,
  icone,
  ativo,
  pequena,
  onPress,
}: {
  texto: string;
  icone?: keyof typeof Ionicons.glyphMap;
  ativo: boolean;
  pequena?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: pequena ? 10 : 12,
        paddingVertical: pequena ? 5 : 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: ativo ? cores.primaria : cores.borda,
        backgroundColor: ativo ? cores.primariaClara : '#fff',
      }}>
      {ativo ? <Ionicons name="checkmark" size={14} color={cores.primaria} /> : icone ? <Ionicons name={icone} size={14} color={cores.textoSuave} /> : null}
      <Text style={{ fontSize: pequena ? 12 : 13, fontWeight: '600', color: ativo ? cores.primaria : cores.texto }}>{texto}</Text>
    </Pressable>
  );
}

/** "Pinheiros · São Paulo/SP"; lojas antigas (sem partes) caem no endereço inteiro. */
function local(s: PetShop) {
  const cidade = s.cidade ? `${s.cidade}${s.uf ? `/${s.uf}` : ''}` : '';
  return [s.bairro, cidade].filter(Boolean).join(' · ') || s.endereco;
}

function CartaoPetShop({ loja: s, agora, km, servicosFiltro }: { loja: PetShop; agora: Date; km: number | null; servicosFiltro: ServicoPetShop[] }) {
  // Serviços filtrados primeiro (o tutor vê logo o que procurou).
  const oferecidos = servicosDaLoja(s).sort(
    (a, b) => Number(servicosFiltro.includes(b)) - Number(servicosFiltro.includes(a)),
  );
  const menor = oferecidos.length ? Math.min(...oferecidos.map((x) => s.servicos[x]!)) : null;
  const soma = servicosFiltro.length ? precoServicos(s.servicos, servicosFiltro) : null;
  const aberto = abertoAgora(s.semana, agora);
  const visiveis = oferecidos.slice(0, 3);

  return (
    <Pressable
      // Já abre com os serviços filtrados marcados.
      onPress={() => router.push({ pathname: '/petshop/[id]', params: { id: s.id, ...(servicosFiltro.length && { servico: servicosFiltro.join(',') }) } })}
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
            {km != null ? <Text style={{ fontSize: 13, fontWeight: '700', color: cores.texto }}>{formatarDistancia(km * 1000)}</Text> : null}
          </View>
        </View>

        {visiveis.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {visiveis.map((x) => (
              <View key={x} style={{ backgroundColor: cores.fundo, borderWidth: 1, borderColor: cores.borda, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ fontSize: 12, color: cores.texto }}>
                  {emojiServico(x)} {nomeServico(x, s.nomesProprios)}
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
            {soma != null ? (
              <>
                {servicosFiltro.length > 1 ? `${servicosFiltro.length} serviços: ` : ''}
                <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>{brl(soma)}</Text>
              </>
            ) : menor != null ? (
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
