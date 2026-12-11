import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BotaoFavorito } from '@/components/botao-favorito';
import { ComprarPacote } from '@/components/comprar-pacote';
import { FotoVeiculo } from '@/components/foto-veiculo';
import { Avatar, Botao, Carregando, Erro, Tela, Texto, cores, raio, type NomeIcone } from '@/components/ui';
import { SelosServicos } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { resumoAgenda } from '@/lib/agenda';
import { watchPerfil, watchPet, watchReviews } from '@/lib/api';
import { motivoNaoAtende, textoAtendimento } from '@/lib/atendimento';
import { brl, chavePrecoLabel, chavesDoServico } from '@/lib/format';
import { distanciaKm, formatarDistancia } from '@/lib/geo';
import { useWatch } from '@/lib/hooks';
import { enviarRascunho, lerRascunho, precoDo } from '@/lib/rascunho';
import type { Perfil } from '@/lib/types';
import { textoVeiculo } from '@/lib/verificacao';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Menor preço que o prestador cobra, para o destaque "a partir de". */
function aPartirDe(p: Perfil) {
  const valores = (p.servicos ?? []).flatMap((s) => chavesDoServico[s].map((k) => p.precos?.[k])).filter((v): v is number => !!v);
  return valores.length ? Math.min(...valores) : null;
}

/** Tela 12 — Perfil público do prestador, no desenho do CareLink. "Solicitar" aparece com um pedido em montagem. */
export default function PerfilPrestador() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, perfil: eu, contato } = useAuth();
  const p = useWatch(watchPerfil, [id]);
  const reviews = useWatch(watchReviews, [id]);
  const rascunho = lerRascunho();
  const pet = useWatch(watchPet, rascunho && eu?.papel === 'tutor' ? [rascunho.petId] : null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [bioAberta, setBioAberta] = useState(false);
  // Comentários das avaliações começam fechados (só o resumo aparece) para a página não ficar longa.
  const [avaliacoesAbertas, setAvaliacoesAbertas] = useState(false);

  if (p === undefined || !reviews) return <Carregando />;
  if (!p || p.papel !== 'prestador') return <Tela><Texto>Prestador não encontrado.</Texto></Tela>;

  const souEu = user?.uid === p.id;
  const souTutor = eu?.papel === 'tutor';
  const naoAtende = pet ? motivoNaoAtende(p, pet) : null;
  const preco = rascunho && souTutor && !naoAtende ? precoDo(p, rascunho) : null;
  const atende = textoAtendimento(p);
  const km = souTutor && eu?.geo && p.geo ? distanciaKm(eu.geo, p.geo) : null;
  const minimo = aPartirDe(p);
  const respostas = (p.aceitos ?? 0) + (p.semResposta ?? 0);
  const desde = p.criadoEm?.toDate?.();
  const bioLonga = (p.bio?.length ?? 0) > 180;
  const distribuicao = [5, 4, 3, 2, 1].map((n) => ({ n, qtd: reviews.filter((r) => r.nota === n).length }));
  const linhasPreco = (p.servicos ?? []).flatMap((s) => chavesDoServico[s]).filter((k) => p.precos?.[k]);

  async function solicitar() {
    setErro('');
    setEnviando(true);
    try {
      const pedidoId = await enviarRascunho(eu!, contato, p!);
      if (pedidoId) {
        router.dismissAll();
        router.push(`/pedido/${pedidoId}`);
      }
    } catch {
      setErro('Não foi possível enviar o pedido. Volte e confira data e horário.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {/* Foto em destaque */}
        <View style={{ height: 320, backgroundColor: cores.primariaClara }}>
          {p.foto ? (
            <Image source={{ uri: p.foto }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Avatar nome={p.nome} tamanho={140} />
            </View>
          )}
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 }} />
          <SafeAreaView edges={['top']} style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
              <BotaoRedondo icone="arrow-back" rotulo="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
              {souTutor ? (
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
                  <BotaoFavorito prestadorId={p.id} tamanho={22} />
                </View>
              ) : null}
            </View>
          </SafeAreaView>
          <View style={{ position: 'absolute', left: 20, right: 20, bottom: 40, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{p.nome}</Text>
              {p.verificado ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primaria, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                  <Ionicons name="shield-checkmark" size={13} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Verificado</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="location" size={14} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 14 }}>
                {[p.bairro, p.cidade].filter(Boolean).join(', ') || 'Local não informado'}
                {km !== null ? ` · ~${formatarDistancia(km * 1000)} de você` : ''}
              </Text>
            </View>
          </View>
        </View>

        {/* Números rápidos, sobre a foto */}
        <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: -26 }}>
          <Fato
            icone="star"
            corIcone={cores.estrela}
            valor={p.avaliacoes ? (p.avaliacao ?? 0).toFixed(1).replace('.', ',') : 'Novo'}
            rotulo={p.avaliacoes ? `${p.avaliacoes} ${p.avaliacoes === 1 ? 'avaliação' : 'avaliações'}` : 'sem avaliações'}
          />
          <Fato icone="briefcase-outline" valor={p.anosExperiencia ? `${p.anosExperiencia} ${p.anosExperiencia === 1 ? 'ano' : 'anos'}` : '–'} rotulo="experiência" />
          <Fato icone="cash-outline" valor={minimo ? brl(minimo) : '–'} rotulo="a partir de" />
        </View>

        <View style={{ paddingHorizontal: 16, gap: 14, marginTop: 14 }}>
          {/* Resposta e serviços feitos */}
          {respostas || p.concluidos ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {respostas ? <Pilula icone="checkmark-done-outline" texto={`Respondeu ${Math.round(((p.aceitos ?? 0) / respostas) * 100)}% dos pedidos`} /> : null}
              {p.concluidos ? <Pilula icone="paw-outline" texto={`${p.concluidos} ${p.concluidos === 1 ? 'serviço feito' : 'serviços feitos'}`} /> : null}
            </View>
          ) : null}
          {p.cancelados ? (
            <Text style={{ fontSize: 12, color: cores.textoSuave, marginTop: -6 }}>
              {p.cancelados} {p.cancelados === 1 ? 'serviço cancelado' : 'serviços cancelados'} depois do aceite.
            </Text>
          ) : null}

          {/* Combina com o pet do pedido em montagem? */}
          {pet ? (
            <Bloco>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name={naoAtende ? 'alert-circle-outline' : 'checkmark-circle'} size={20} color={naoAtende ? cores.aviso : cores.primaria} />
                <Text style={{ flex: 1, fontWeight: '700', color: cores.texto }}>{naoAtende ? `${naoAtende}: não dá para pedir para ${pet.nome}.` : `Atende ${pet.nome}`}</Text>
              </View>
            </Bloco>
          ) : null}

          {/* Serviços e valores */}
          <Bloco titulo="Serviços e valores">
            <SelosServicos servicos={p.servicos ?? []} />
            <View style={{ marginTop: 10 }}>
              {linhasPreco.map((k) => (
                <Linha key={k} rotulo={chavePrecoLabel[k]} valor={brl(p.precos![k]!)} />
              ))}
              {p.precos?.petExtra ? <Linha rotulo="Pet adicional no mesmo serviço" valor={`+ ${brl(p.precos.petExtra)}`} /> : null}
            </View>
          </Bloco>

          {/* Pacotes de passeio com desconto (tutor, pagamento pelo app ligado) */}
          {souTutor && !souEu && p.servicos?.includes('passeio') && (p.precos?.passeio30 || p.precos?.passeio60) ? (
            <Bloco titulo="Pacotes de passeio">
              <ComprarPacote prestador={p} />
            </Bloco>
          ) : null}

          {/* Quando e quem atende */}
          <Bloco titulo="Atendimento">
            <Info icone="calendar-outline" texto={resumoAgenda(p.agenda)} />
            {atende ? <Info icone="paw-outline" texto={atende} /> : <Info icone="paw-outline" texto="Atende todos os pets e portes" />}
          </Bloco>

          {/* Sobre */}
          {p.bio ? (
            <Bloco titulo="Sobre">
              <Text style={{ fontSize: 15, color: cores.texto, lineHeight: 22 }} numberOfLines={bioAberta || !bioLonga ? undefined : 4}>
                {p.bio}
              </Text>
              {bioLonga ? (
                <Pressable onPress={() => setBioAberta((a) => !a)} hitSlop={8}>
                  <Text style={{ color: cores.primaria, fontWeight: '600', marginTop: 6 }}>{bioAberta ? 'Ver menos' : 'Ver mais'}</Text>
                </Pressable>
              ) : null}
              {desde ? (
                <Text style={{ color: cores.textoSuave, fontSize: 12, marginTop: 8 }}>
                  No Petrilha desde {MESES[desde.getMonth()]}/{desde.getFullYear()}
                </Text>
              ) : null}
            </Bloco>
          ) : null}

          {/* Avaliações */}
          <Bloco titulo="Avaliações">
            {reviews.length ? (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <View style={{ alignItems: 'center', width: 76 }}>
                    <Text style={{ fontSize: 34, fontWeight: '800', color: cores.texto }}>{(p.avaliacao ?? 0).toFixed(1).replace('.', ',')}</Text>
                    <Estrelas nota={Math.round(p.avaliacao ?? 0)} tamanho={12} />
                    <Text style={{ fontSize: 11, color: cores.textoSuave, marginTop: 2 }}>{reviews.length} no total</Text>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    {distribuicao.map(({ n, qtd }) => (
                      <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ width: 10, fontSize: 11, color: cores.textoSuave }}>{n}</Text>
                        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: cores.borda, overflow: 'hidden' }}>
                          <View style={{ width: `${(qtd / reviews.length) * 100}%`, height: '100%', backgroundColor: cores.estrela }} />
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
                {/* Abre e fecha os comentários */}
                <Pressable
                  onPress={() => setAvaliacoesAbertas((a) => !a)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: avaliacoesAbertas }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    minHeight: 44,
                    borderTopWidth: 1,
                    borderTopColor: cores.borda,
                    paddingTop: 10,
                    opacity: pressed ? 0.6 : 1,
                  })}>
                  <Text style={{ color: cores.primaria, fontWeight: '700' }}>
                    {avaliacoesAbertas ? 'Ocultar comentários' : `Ver comentários (${reviews.length})`}
                  </Text>
                  <Ionicons name={avaliacoesAbertas ? 'chevron-up' : 'chevron-down'} size={16} color={cores.primaria} />
                </Pressable>
                {avaliacoesAbertas && reviews.slice(0, 3).map((r) => (
                  <View key={r.id} style={{ borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 12, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Avatar nome={r.tutorNome} tamanho={32} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '700', color: cores.texto }}>{r.tutorNome}</Text>
                        {r.criadoEm?.toDate ? <Text style={{ fontSize: 11, color: cores.textoSuave }}>{r.criadoEm.toDate().toLocaleDateString('pt-BR')}</Text> : null}
                      </View>
                      <Estrelas nota={r.nota} tamanho={13} />
                    </View>
                    {r.comentario ? <Text style={{ color: cores.texto, lineHeight: 20 }}>“{r.comentario}”</Text> : null}
                  </View>
                ))}
                {avaliacoesAbertas && reviews.length > 3 ? (
                  <Pressable onPress={() => router.push(`/avaliacoes/${p.id}`)} hitSlop={8}>
                    <Text style={{ color: cores.primaria, fontWeight: '700' }}>Ver todas as {reviews.length} avaliações</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Text style={{ color: cores.textoSuave }}>Ainda sem avaliações. Seja o primeiro a contratar!</Text>
            )}
          </Bloco>

          {p.servicos?.includes('transporte') && p.transporteOk && p.veiculo && p.fotoVeiculo ? <FotoVeiculo foto={p.fotoVeiculo} /> : null}
          {p.servicos?.includes('transporte') && p.transporteOk && p.veiculo ? (
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: cores.azulClaro, borderRadius: 14, padding: 12 }}>
              <Ionicons name="car-sport" size={24} color={cores.azul} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: cores.texto }}>{textoVeiculo(p.veiculo)}</Text>
                <Text style={{ color: cores.textoSuave, fontSize: 12 }}>CNH e documento do carro conferidos. A placa aparece no pedido aceito.</Text>
              </View>
            </View>
          ) : null}

          {p.verificado ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 4 }}>
              <Ionicons name="shield-checkmark-outline" size={18} color={cores.primaria} />
              <Text style={{ flex: 1, color: cores.textoSuave, fontSize: 12 }}>
                Identidade, selfie, comprovante de residência e antecedentes criminais conferidos pela equipe do Petrilha.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Ações fixas embaixo */}
      {souTutor && !souEu ? (
        <View style={{ gap: 6, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: cores.borda }}>
          <Erro>{erro}</Erro>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ marginRight: 4 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: cores.primaria }}>{preco != null ? brl(preco) : minimo ? brl(minimo) : '–'}</Text>
              <Text style={{ fontSize: 11, color: cores.textoSuave }}>{preco != null ? 'este pedido' : 'a partir de'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              {preco != null ? (
                <Botao titulo="Solicitar serviço" carregando={enviando} onPress={solicitar} />
              ) : naoAtende ? (
                <Botao titulo="Escolher outro prestador" variante="secundario" onPress={() => router.back()} />
              ) : (
                <Botao titulo="Pedir um serviço" onPress={() => router.push('/tutor')} />
              )}
            </View>
          </View>
        </View>
      ) : souEu ? (
        <View style={{ padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: cores.borda }}>
          <Botao titulo="Editar meu perfil" variante="secundario" onPress={() => router.push('/meus-dados')} />
        </View>
      ) : null}
    </View>
  );
}

function Estrelas({ nota, tamanho }: { nota: number; tamanho: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Ionicons key={s} name={s <= nota ? 'star' : 'star-outline'} size={tamanho} color={cores.estrela} />
      ))}
    </View>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3 }}>
      <Text style={{ flex: 1, color: cores.texto }}>{rotulo}</Text>
      <Text style={{ color: cores.texto, fontWeight: '700' }}>{valor}</Text>
    </View>
  );
}

function Info({ icone, texto }: { icone: NomeIcone; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 3 }}>
      <Ionicons name={icone} size={18} color={cores.primaria} />
      <Text style={{ flex: 1, color: cores.texto, lineHeight: 20 }}>{texto}</Text>
    </View>
  );
}

function Pilula({ icone, texto }: { icone: NomeIcone; texto: string }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: cores.primariaClara, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
      <Ionicons name={icone} size={14} color={cores.primaria} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: cores.primaria, flexShrink: 1 }} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}

function Fato({ icone, corIcone = cores.primaria, valor, rotulo }: { icone: NomeIcone; corIcone?: string; valor: string; rotulo: string }) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#fff',
        borderRadius: raio.g,
        borderWidth: 1,
        borderColor: cores.borda,
        paddingVertical: 10,
        paddingHorizontal: 6,
        alignItems: 'center',
        gap: 2,
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}>
      <Ionicons name={icone} size={18} color={corIcone} />
      <Text style={{ fontSize: 15, fontWeight: '800', color: cores.texto }} numberOfLines={1}>
        {valor}
      </Text>
      <Text style={{ fontSize: 11, color: cores.textoSuave }} numberOfLines={1}>
        {rotulo}
      </Text>
    </View>
  );
}

function Bloco({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 14 }}>
      {titulo ? <Text style={{ fontSize: 15, fontWeight: '700', color: cores.primaria, marginBottom: 10 }}>{titulo}</Text> : null}
      {children}
    </View>
  );
}

function BotaoRedondo({ icone, rotulo, onPress }: { icone: NomeIcone; rotulo: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icone} size={22} color={cores.texto} />
    </Pressable>
  );
}
