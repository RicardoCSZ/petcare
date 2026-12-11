import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { CapaAjustavel } from '@/components/capa-ajustavel';
import { ItemAvaliacao, ResumoAvaliacoes } from '@/components/lista-avaliacoes';
import { ICONE, FormLoja, LinhaDado } from '@/components/loja-ui';
import { Botao, Carregando, Nota, Subtitulo, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { brl, ehProprio, nomeServico } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { ajustarFotoLoja, responderAvaliacao, servicosDaLoja, watchAvaliacoesLoja, watchMinhaLoja } from '@/lib/lojas';
import { notify } from '@/lib/notify';
import type { AvaliacaoLoja } from '@/lib/types';

/** Pet shop — Minha loja: o que o tutor vê (foto, serviços, endereço, horário) e a edição. */
export default function DadosLoja() {
  const { user, perfil, loading } = useAuth();
  const loja = useWatch(watchMinhaLoja, user ? [user.uid] : null);
  const [editando, setEditando] = useState(false);
  const avaliacoes = useWatch(watchAvaliacoesLoja, user ? [user.uid] : null);
  const [verTodas, setVerTodas] = useState(false);

  if (loading || (user && loja === undefined)) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop' || !loja) return <Redirect href="/loja" />;
  if (editando) return <FormLoja uid={user.uid} loja={loja} onFim={() => setEditando(false)} />;

  const servicos = servicosDaLoja(loja);
  const menorPreco = Math.min(...servicos.map((sv) => loja.servicos[sv] ?? Infinity));
  const cor = cores.azul;
  const claro = cores.azulClaro;
  const editar = () => setEditando(true);

  return (
    <Tela>
      <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
        {loja.foto ? (
          <CapaAjustavel uri={loja.foto} ajuste={loja.fotoAjuste} altura={150} raio={0} onSalvar={(a) => ajustarFotoLoja(loja.id, a)} />
        ) : (
          <LinearGradient colors={[claro, '#CFE0FA']} style={{ height: 110, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="storefront" size={50} color={cor} />
          </LinearGradient>
        )}
        <View style={{ padding: 14, gap: 2 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{loja.nome}</Text>
          {loja.avaliacoes ? <Nota nota={loja.avaliacao} total={loja.avaliacoes} /> : <Texto suave tamanho={13}>Sem avaliações ainda</Texto>}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Subtitulo>Dados da loja</Subtitulo>
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          <LinhaDado
            primeiro
            icone="pricetags-outline"
            cor={cor}
            fundo={claro}
            titulo="Serviços e preços"
            texto={`${servicos.length} serviço${servicos.length === 1 ? '' : 's'}${Number.isFinite(menorPreco) ? ` · a partir de ${brl(menorPreco)}` : ''}`}
            onPress={editar}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {servicos.map((sv) => (
                <View key={sv} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.fundo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Ionicons name={ehProprio(sv) ? 'star-outline' : ICONE[sv]} size={12} color={cor} />
                  <Text style={{ fontSize: 12, color: cores.texto }}>
                    {nomeServico(sv, loja.nomesProprios)} · {brl(loja.servicos[sv]!)}
                  </Text>
                </View>
              ))}
            </View>
          </LinhaDado>
          <LinhaDado icone="location-outline" cor={cor} fundo={claro} titulo="Endereço e contato" texto={[loja.endereco, loja.telefone].filter(Boolean).join(' · ')} onPress={editar} />
          <LinhaDado icone="time-outline" cor={cor} fundo={claro} titulo="Horário" texto={loja.horario || 'Não informado'} onPress={editar} />
          <LinhaDado icone="chatbubble-ellipses-outline" cor={cor} fundo={claro} titulo="Sobre a loja" texto={loja.descricao || 'Conte aos tutores o que sua loja tem de especial'} onPress={editar} />
        </View>
        <Texto suave tamanho={12}>
          O tutor paga o serviço direto na loja. Ele mesmo leva o pet ou chama um motorista do Petrilha.
        </Texto>
      </View>

      {/* Avaliações dos tutores, com resposta pública da loja */}
      <View style={{ gap: 8 }}>
        <Subtitulo>Avaliações</Subtitulo>
        {!avaliacoes || avaliacoes.length === 0 ? (
          <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 16, alignItems: 'center', gap: 6 }}>
            <Ionicons name="star-outline" size={28} color={cores.textoSuave} />
            <Texto suave centro tamanho={13}>
              As notas dos tutores aparecem aqui depois dos primeiros atendimentos.
            </Texto>
          </View>
        ) : (
          <>
            <ResumoAvaliacoes media={loja.avaliacao} reviews={avaliacoes} />
            <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 14 }}>
              {(verTodas ? avaliacoes : avaliacoes.slice(0, 5)).map((r, i) => (
                <View key={r.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda, paddingBottom: 10 }}>
                  <ItemAvaliacao r={r} />
                  <Responder avaliacao={r} />
                </View>
              ))}
            </View>
            {avaliacoes.length > 5 && !verTodas && (
              <Pressable onPress={() => setVerTodas(true)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 10 }}>
                <Text style={{ color: cor, fontWeight: '700' }}>Ver todas as {avaliacoes.length} avaliações</Text>
              </Pressable>
            )}
          </>
        )}
      </View>

      <Botao titulo="Editar informações" cor={cor} icone={<Ionicons name="create-outline" size={18} color="#fff" />} onPress={editar} />
      <Botao
        titulo="Ver como o tutor vê"
        variante="secundario"
        cor={cor}
        icone={<Ionicons name="eye-outline" size={18} color={cor} />}
        onPress={() => router.push({ pathname: '/petshop/[id]', params: { id: loja.id, ver: '1' } })}
      />
    </Tela>
  );
}

/** Responder (ou editar a resposta de) uma avaliação; a resposta aparece para todos os tutores. */
function Responder({ avaliacao: r }: { avaliacao: AvaliacaoLoja }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(r.resposta ?? '');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setSalvando(true);
    try {
      await responderAvaliacao(r.id, texto);
      setAberto(false);
    } catch {
      notify('Erro', 'Não foi possível salvar a resposta. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <Pressable
        onPress={() => setAberto(true)}
        accessibilityRole="button"
        hitSlop={6}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 50, alignSelf: 'flex-start', paddingVertical: 4 }}>
        <Ionicons name={r.resposta ? 'create-outline' : 'chatbubble-outline'} size={15} color={cores.azul} />
        <Text style={{ color: cores.azul, fontWeight: '700', fontSize: 13 }}>{r.resposta ? 'Editar resposta' : 'Responder'}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ marginLeft: 50, gap: 8 }}>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        placeholder={`Obrigado pela visita, ${r.tutorNome.split(' ')[0]}!`}
        placeholderTextColor={cores.textoSuave}
        multiline
        maxLength={500}
        accessibilityLabel="Resposta da loja"
        style={{ minHeight: 70, borderWidth: 1, borderColor: cores.borda, borderRadius: raio.m, padding: 10, color: cores.texto, textAlignVertical: 'top', backgroundColor: cores.fundo }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Botao titulo="Cancelar" variante="claro" onPress={() => setAberto(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao titulo={texto.trim() ? 'Publicar' : 'Apagar resposta'} cor={cores.azul} carregando={salvando} onPress={salvar} />
        </View>
      </View>
    </View>
  );
}
