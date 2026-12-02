import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { tituloPedido } from '@/components/cartao-pedido';
import { AJUSTE_PADRAO, FotoAjustada, ZOOM_MAX } from '@/components/foto-ajustavel';
import { Botao, Carregando, Link, Texto, cores, raio } from '@/components/ui';
import { SeloStatus, visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { registrarAcesso } from '@/lib/acessos';
import { ajustarFotoPet, atualizarFotoPet, excluirPet, watchPedidosTutor, watchPet } from '@/lib/api';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { FOTO_PET, escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';
import { limparModelo } from '@/lib/repetir';
import type { AjusteFoto } from '@/lib/types';

/** Tela 5 — Detalhe do pet. */
export default function PerfilPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pet = useWatch(watchPet, [id]);
  const { user, perfil } = useAuth();
  // Co-tutor também abre (só para ver): os serviços são os do dono do pet.
  const pedidos = useWatch(watchPedidosTutor, pet ? [pet.donoId] : null);
  const topo = useSafeAreaInsets().top;
  const [salvandoFoto, setSalvandoFoto] = useState(false);
  /** Rascunho do enquadramento enquanto o dono ajusta a foto; null = fora do modo de ajuste. */
  const [ajuste, setAjuste] = useState<AjusteFoto | null>(null);

  // Co-tutor abriu a ficha (saúde, veterinário): fica no registro "quem viu a ficha" do dono.
  const deOutro = pet && user && pet.donoId !== user.uid ? pet : null;
  useEffect(() => {
    if (deOutro && perfil) registrarAcesso(deOutro.donoId, perfil.nome, deOutro, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deOutro?.id, perfil?.nome]);

  if (pet === undefined) return <Carregando />;
  if (!pet) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 12 }}>
        <Texto>Pet não encontrado.</Texto>
        <Link onPress={() => router.back()}>Voltar</Link>
      </SafeAreaView>
    );
  }

  async function excluir() {
    if (!(await confirm('Excluir pet', `Excluir ${pet!.nome}? Pedidos antigos continuam no histórico.`, 'Excluir'))) return;
    try {
      await excluirPet(pet!.id);
      router.back();
    } catch {
      notify('Erro', 'Não foi possível excluir.');
    }
  }

  async function trocarFoto() {
    const origem = await perguntarOrigem(`Foto de ${pet!.nome}`);
    if (!origem) return;
    setSalvandoFoto(true);
    try {
      const img = await escolherImagem(origem, FOTO_PET);
      if (img) {
        await atualizarFotoPet(pet!.id, img);
        setAjuste(AJUSTE_PADRAO); // já abre o enquadramento
      }
    } catch {
      notify('Erro', 'Não foi possível salvar a foto.');
    } finally {
      setSalvandoFoto(false);
    }
  }

  async function salvarAjuste() {
    if (!ajuste) return;
    setSalvandoFoto(true);
    try {
      await ajustarFotoPet(pet!.id, ajuste);
      setAjuste(null);
    } catch {
      notify('Erro', 'Não foi possível salvar o ajuste.');
    } finally {
      setSalvandoFoto(false);
    }
  }

  const zoom = (passo: number) =>
    setAjuste((a) => a && { ...a, zoom: Math.min(ZOOM_MAX, Math.max(1, Math.round((a.zoom + passo) * 10) / 10)) });

  async function removerFoto() {
    if (!(await confirm('Remover foto', `Remover a foto de ${pet!.nome}?`, 'Remover'))) return;
    await atualizarFotoPet(pet!.id, null).catch(() => notify('Erro', 'Não foi possível remover a foto.'));
  }

  const botaoFoto = (icone: 'remove' | 'add' | 'refresh' | 'close' | 'expand', onPress: () => void, rotulo: string, desativado = false) => (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      accessibilityLabel={rotulo}
      style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <Ionicons name={icone} size={20} color={cores.texto} />
    </Pressable>
  );

  const meu = pet.donoId === user?.uid;
  const servicosPet = (pedidos ?? []).filter((p) => p.petId === pet.id || p.outrosPetIds?.includes(pet.id));
  const concluidosPet = servicosPet.filter((p) => p.status === 'concluido').length;
  // Telefone no texto do veterinário (8+ dígitos) vira botão de ligar.
  const telefoneVet = (pet.contatoVeterinario?.match(/[\d()\s-]{8,}/)?.[0] ?? '').replace(/\D/g, '');

  const botaoTopo = (icone: 'arrow-back' | 'pencil', onPress: () => void) => (
    <Pressable
      onPress={onPress}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icone} size={20} color={cores.texto} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ height: 300 }}>
          {pet.foto ? (
            <FotoAjustada uri={pet.foto} ajuste={ajuste ?? pet.fotoAjuste} onChange={ajuste ? setAjuste : undefined} />
          ) : (
            <LinearGradient colors={[cores.primariaClara, '#CFE9DE']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <MaterialCommunityIcons name={pet.especie === 'gato' ? 'cat' : pet.especie === 'cachorro' ? 'dog' : 'paw'} size={120} color={cores.primaria} />
              {meu && (
                <Pressable
                  onPress={trocarFoto}
                  disabled={salvandoFoto}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: cores.primaria, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 }}>
                  {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={18} color="#fff" />}
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Adicionar foto {pet.sexo === 'femea' ? 'da' : 'do'} {pet.nome}</Text>
                </Pressable>
              )}
            </LinearGradient>
          )}
          {pet.foto && ajuste && (
            <>
              <View pointerEvents="none" style={{ position: 'absolute', top: topo + 64, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 }}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>Arraste para posicionar</Text>
              </View>
              <View style={{ position: 'absolute', left: 16, right: 16, bottom: 32, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {botaoFoto('remove', () => zoom(-0.2), 'Diminuir zoom', ajuste.zoom <= 1)}
                {botaoFoto('add', () => zoom(0.2), 'Aumentar zoom', ajuste.zoom >= ZOOM_MAX)}
                {botaoFoto('refresh', () => setAjuste(AJUSTE_PADRAO), 'Centralizar')}
                <View style={{ flex: 1 }} />
                {botaoFoto('close', () => setAjuste(null), 'Cancelar ajuste')}
                <Pressable
                  onPress={salvarAjuste}
                  disabled={salvandoFoto}
                  accessibilityLabel="Salvar ajuste"
                  style={{ height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: cores.primaria, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="checkmark" size={20} color="#fff" />}
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Salvar</Text>
                </Pressable>
              </View>
            </>
          )}
          {meu && pet.foto && !ajuste && (
            <View style={{ position: 'absolute', right: 16, bottom: 32, flexDirection: 'row', gap: 10 }}>
              {botaoFoto('expand', () => setAjuste(pet.fotoAjuste ?? AJUSTE_PADRAO), 'Ajustar foto')}
              <Pressable
                onPress={removerFoto}
                accessibilityLabel="Remover foto"
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="trash-outline" size={20} color={cores.perigo} />
              </Pressable>
              <Pressable
                onPress={trocarFoto}
                disabled={salvandoFoto}
                accessibilityLabel="Trocar foto"
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center' }}>
                {salvandoFoto ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={20} color="#fff" />}
              </Pressable>
            </View>
          )}
          <View style={{ position: 'absolute', top: topo + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
            {botaoTopo('arrow-back', () => (router.canGoBack() ? router.back() : router.replace('/')))}
            {meu && botaoTopo('pencil', () => router.push({ pathname: '/pet/novo', params: { id: pet.id } }))}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, gap: 16, marginTop: -20, backgroundColor: cores.fundo, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          {/* Nome e dados básicos */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: cores.texto, flexShrink: 1 }} numberOfLines={1}>
                {pet.nome}
              </Text>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: pet.sexo === 'macho' ? cores.azulClaro : '#FCE7F1', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={pet.sexo === 'macho' ? 'male' : 'female'} size={17} color={pet.sexo === 'macho' ? cores.azul : '#E0559B'} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pilula icone={ICONE_ESPECIE[pet.especie]} texto={pet.raca || ESPECIE[pet.especie]} />
              <Pilula icone="cake-variant-outline" texto={pet.idadeAnos ? `${pet.idadeAnos} ${pet.idadeAnos === 1 ? 'ano' : 'anos'}` : 'Filhote'} />
              <Pilula icone="weight-kilogram" texto={`${pet.pesoKg} kg`} />
            </View>
          </View>

          {/* Quatro blocos coloridos */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Bloco icone="ruler" cor={cores.primaria} fundo={cores.primariaClara} valor={PORTE[pet.porte]} rotulo="Porte" />
            <Bloco icone="emoticon-happy-outline" cor={cores.aviso} fundo={cores.avisoClaro} valor={pet.temperamento || '—'} rotulo="Temperamento" />
            <Bloco icone="medical-bag" cor={cores.roxo} fundo={cores.roxoClaro} valor={pet.castrado ? 'Castrado' : 'Não castrado'} rotulo="Castração" />
            <Bloco icone="needle" cor={cores.azul} fundo={cores.azulClaro} valor={String(pet.vacinas.length)} rotulo={pet.vacinas.length === 1 ? 'Vacina' : 'Vacinas'} />
          </View>

          {/* Saúde */}
          <Secao icone="heart-pulse" titulo="Saúde">
            <Text style={{ fontSize: 13, fontWeight: '700', color: cores.textoSuave }}>VACINAS</Text>
            {pet.vacinas.length === 0 ? (
              <Text style={{ color: cores.textoSuave }}>Nenhuma informada. Mantenha as vacinas em dia para os passeios.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {pet.vacinas.map((v) => (
                  <View key={v} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primariaClara, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Ionicons name="checkmark-circle" size={15} color={cores.sucesso} />
                    <Text style={{ color: cores.primaria, fontWeight: '700' }}>{v}</Text>
                  </View>
                ))}
              </View>
            )}
            <Text style={{ fontSize: 13, fontWeight: '700', color: cores.textoSuave, marginTop: 6 }}>NECESSIDADES ESPECIAIS</Text>
            <Text style={{ color: pet.necessidadesEspeciais ? cores.texto : cores.textoSuave, lineHeight: 20 }}>{pet.necessidadesEspeciais || 'Não possui'}</Text>
          </Secao>

          {/* Recados para o prestador */}
          {pet.observacoes ? (
            <View style={{ flexDirection: 'row', gap: 10, backgroundColor: cores.avisoClaro, borderRadius: raio.g, padding: 14 }}>
              <Ionicons name="chatbox-ellipses" size={20} color={cores.aviso} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '800', color: cores.texto }}>Para o prestador saber</Text>
                <Text style={{ color: cores.texto, lineHeight: 20 }}>{pet.observacoes}</Text>
              </View>
            </View>
          ) : null}

          {/* Veterinário */}
          {pet.contatoVeterinario ? (
            <Secao icone="hospital-box-outline" titulo="Veterinário">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ flex: 1, color: cores.texto, lineHeight: 20 }}>{pet.contatoVeterinario}</Text>
                {telefoneVet ? (
                  <Pressable
                    onPress={() => Linking.openURL(`tel:${telefoneVet}`)}
                    accessibilityLabel="Ligar para o veterinário"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primaria, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
                    <Ionicons name="call" size={14} color="#fff" />
                    <Text style={{ color: '#fff', fontWeight: '700' }}>Ligar</Text>
                  </Pressable>
                ) : null}
              </View>
            </Secao>
          ) : null}

          {/* Lembretes de saúde (só o dono) */}
          {user?.uid === pet.donoId && (
            <Pressable onPress={() => router.push(`/saude-pet/${pet.id}`)} accessibilityRole="button">
              <Secao icone="needle" titulo="Lembretes de saúde">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ flex: 1, color: cores.textoSuave, lineHeight: 20 }}>Vacina, vermífugo, antipulgas, banho e consultas com aviso no celular.</Text>
                  <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
                </View>
              </Secao>
            </Pressable>
          )}

          {/* Serviços com este pet */}
          <Secao icone="paw" titulo="Serviços com o pet">
            {servicosPet.length === 0 ? (
              <Text style={{ color: cores.textoSuave }}>Nenhum serviço ainda.</Text>
            ) : (
              <>
                <Text style={{ color: cores.textoSuave }}>
                  {concluidosPet} {concluidosPet === 1 ? 'serviço concluído' : 'serviços concluídos'}
                </Text>
                {servicosPet.slice(0, 3).map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push(`/pedido/${p.id}`)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: cores.borda }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: visualServico[p.tipo].claro, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={visualServico[p.tipo].icone} size={17} color={visualServico[p.tipo].cor} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontWeight: '700', color: cores.texto }}>
                        {tituloPedido(p)}
                      </Text>
                      <Text style={{ fontSize: 12, color: cores.textoSuave }}>
                        {dataHora(p.agendadoPara)} · {p.prestadorNome.split(' ')[0]}
                      </Text>
                    </View>
                    <SeloStatus status={p.status} />
                  </Pressable>
                ))}
              </>
            )}
            {meu && (
              <Pressable
                onPress={() => router.push({ pathname: '/acessos-pet', params: { petId: pet.id } })}
                accessibilityRole="link"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: cores.borda }}>
                <MaterialCommunityIcons name="eye-outline" size={20} color={cores.primaria} />
                <Text style={{ flex: 1, color: cores.primaria, fontWeight: '700' }}>Quem viu a ficha {pet.sexo === 'femea' ? 'da' : 'do'} {pet.nome}</Text>
                <Ionicons name="chevron-forward" size={18} color={cores.primaria} />
              </Pressable>
            )}
            <Pressable
              onPress={() => router.push({ pathname: '/historico-pet/[id]', params: { id: pet.id } })}
              accessibilityRole="link"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: cores.borda }}>
              <MaterialCommunityIcons name="clipboard-text-clock-outline" size={20} color={cores.primaria} />
              <Text style={{ flex: 1, color: cores.primaria, fontWeight: '700' }}>Histórico completo: diário, rotina, remédios</Text>
              <Ionicons name="chevron-forward" size={18} color={cores.primaria} />
            </Pressable>
          </Secao>

          {/* Ações (só o dono; o co-tutor só acompanha) */}
          {meu ? (
            <>
              <Botao
                titulo={pet.especie === 'cachorro' ? 'Pedir um passeio' : 'Pedir hospedagem'}
                icone={<Ionicons name={pet.especie === 'cachorro' ? 'walk' : 'home'} size={18} color="#fff" />}
                onPress={() => {
                  limparModelo();
                  router.push(pet.especie === 'cachorro' ? '/solicitar/passeio' : '/solicitar/petsitter');
                }}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Botao titulo="Editar ficha" variante="secundario" onPress={() => router.push({ pathname: '/pet/novo', params: { id: pet.id } })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Botao titulo="Excluir pet" variante="perigoContorno" onPress={excluir} />
                </View>
              </View>
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
              <Ionicons name="people-outline" size={18} color={cores.textoSuave} />
              <Text style={{ color: cores.textoSuave }}>Você acompanha {pet.nome} como co-tutor.</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const PORTE = { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' } as const;
const ESPECIE = { cachorro: 'Cachorro', gato: 'Gato', outro: 'Pet' } as const;
const ICONE_ESPECIE = { cachorro: 'dog', gato: 'cat', outro: 'paw' } as const;
type IconeMCI = keyof typeof MaterialCommunityIcons.glyphMap;

function Pilula({ icone, texto }: { icone: IconeMCI; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#fff', borderRadius: 999, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 10, paddingVertical: 5 }}>
      <MaterialCommunityIcons name={icone} size={15} color={cores.primaria} />
      <Text style={{ color: cores.texto, fontWeight: '600' }}>{texto}</Text>
    </View>
  );
}

function Bloco({ icone, cor, fundo, valor, rotulo }: { icone: IconeMCI; cor: string; fundo: string; valor: string; rotulo: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icone} size={21} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto }} numberOfLines={1}>
          {valor}
        </Text>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>{rotulo}</Text>
      </View>
    </View>
  );
}

function Secao({ icone, titulo, children }: { icone: IconeMCI; titulo: string; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
        <MaterialCommunityIcons name={icone} size={20} color={cores.primaria} />
        <Text style={{ fontSize: 16, fontWeight: '800', color: cores.texto }}>{titulo}</Text>
      </View>
      {children}
    </View>
  );
}
