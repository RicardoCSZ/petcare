import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CabecalhoInicio } from '@/components/cabecalho-inicio';
import { CartaoAcontecendo } from '@/components/cartao-acontecendo';
import { CartaoPedido, tituloPedido } from '@/components/cartao-pedido';
import { IconePasseioAnimado } from '@/components/icone-passeio';
import { IconePetSitterAnimado } from '@/components/icone-petsitter';
import { IconeTransporteAnimado } from '@/components/icone-transporte';
import { Avatar, Tela, cores, raio } from '@/components/ui';
import { FotoPet, visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { fimDoServico } from '@/lib/agenda';
import { watchMeusPets, watchPedidosTutor, watchPerfil } from '@/lib/api';
import { useFamiliaQueAcompanho } from '@/lib/familia';
import { watchFavoritos } from '@/lib/favoritos';
import { brl, statusFinais } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { limparModelo, repetirPedido } from '@/lib/repetir';
import type { Pedido, Pet, StatusPedido, TipoServico } from '@/lib/types';

/** Status em que o serviço já começou e ainda não terminou (fora: aguardando, aceito e os finais). */
const STATUS_EM_ANDAMENTO: StatusPedido[] = ['a_caminho', 'em_andamento', 'no_petshop', 'servico_iniciado', 'pronto_retorno', 'retornando'];
/** Folga após o fim previsto: passado isso, o pedido não é mais tratado como "acontecendo agora". */
const FOLGA_FIM_MS = 6 * 60 * 60_000;

/** Só o que está de fato em andamento: nunca finalizado, nem pedido esquecido aberto após o fim previsto. */
function emAndamento(p: Pedido, agora = Date.now()) {
  if (statusFinais.includes(p.status) || !STATUS_EM_ANDAMENTO.includes(p.status)) return false;
  const fim = fimDoServico(p.agendadoPara.toDate(), p.duracaoMin).getTime();
  return agora <= fim + FOLGA_FIM_MS;
}

/** Ainda não começou: esperando o prestador responder ou já confirmado para mais tarde. */
function aguardandoOuConfirmado(p: Pedido, agora = Date.now()) {
  if (p.status !== 'aguardando' && p.status !== 'aceito') return false;
  // Confirmado que já passou do fim previsto sem começar: some do início (fica em Serviços).
  return agora <= fimDoServico(p.agendadoPara.toDate(), p.duracaoMin).getTime() + FOLGA_FIM_MS;
}

const servicos: Record<TipoServico, { titulo: string; desc: string; rota: Href; icone: (cor: string) => ReactNode }> = {
  passeio: { titulo: 'Passear com meu pet', desc: 'Passeadores avaliados, perto de você', rota: '/solicitar/passeio', icone: (c) => <IconePasseioAnimado cor={c} tamanho={60} /> },
  transporte: { titulo: 'Levar ao Pet Shop', desc: 'Ida e volta seguras', rota: '/solicitar/petshop', icone: (c) => <IconeTransporteAnimado cor={c} /> },
  petsitter: { titulo: 'Hospedagem', desc: 'Na casa de um cuidador', rota: '/solicitar/petsitter', icone: (c) => <IconePetSitterAnimado cor={c} /> },
};

function abrirServico(tipo: TipoServico) {
  limparModelo(); // pedido novo, não repetição
  router.push(servicos[tipo].rota);
}

/** Tela 3 — Início do tutor. */
export default function InicioTutor() {
  const { user, perfil } = useAuth();
  const pets = useWatch(watchMeusPets, user ? [user.uid] : null);
  const pedidos = useWatch(watchPedidosTutor, user ? [user.uid] : null);
  const favoritos = useWatch(watchFavoritos, user ? [user.uid] : null);
  const ativos = pedidos?.filter((p) => emAndamento(p)) ?? [];
  // Aguardando resposta primeiro, depois os confirmados, cada grupo pelo horário.
  const proximos = (pedidos?.filter((p) => aguardandoOuConfirmado(p)) ?? []).sort(
    (a, b) => Number(b.status === 'aguardando') - Number(a.status === 'aguardando') || a.agendadoPara.toMillis() - b.agendadoPara.toMillis(),
  );
  // Último serviço concluído (a lista vem do mais recente para o mais antigo).
  const ultimo = pedidos?.find((p) => p.status === 'concluido');
  const paraAvaliar = pedidos?.filter((p) => p.status === 'concluido' && !p.avaliado).length ?? 0;

  return (
    <Tela semPadding>
      <CabecalhoInicio
        nome={perfil?.nome}
        subtitulo={
          ativos.length
            ? `Você tem ${ativos.length} ${ativos.length === 1 ? 'serviço em andamento' : 'serviços em andamento'}.`
            : paraAvaliar
              ? `${paraAvaliar === 1 ? 'Um serviço espera' : `${paraAvaliar} serviços esperam`} sua avaliação.`
              : 'Do que seu pet precisa hoje?'
        }
        espacoAbaixo={58}
      />

      {/* Meus pets, sobre o cabeçalho */}
      <CartaoPets pets={pets} />

      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 22 }}>
        {ativos.length > 0 && (
          <Secao titulo="Acontecendo agora" acao={ativos.length > 2 ? { texto: `Ver todos (${ativos.length})`, onPress: () => router.push('/tutor/servicos') } : undefined}>
            {ativos.slice(0, 2).map((p) => (
              <CartaoAcontecendo key={p.id} pedido={p} />
            ))}
          </Secao>
        )}

        {proximos.length > 0 && (
          <Secao
            titulo={proximos.some((p) => p.status === 'aguardando') ? 'Aguardando e confirmados' : 'Próximos serviços'}
            acao={proximos.length > 2 ? { texto: `Ver todos (${proximos.length})`, onPress: () => router.push('/tutor/servicos') } : undefined}>
            {proximos.slice(0, 2).map((p) => (
              <CartaoPedido key={p.id} pedido={p} visao="tutor" />
            ))}
          </Secao>
        )}

        <FamiliaQueAcompanho />

        <Secao titulo="Serviços">
          <CartaoDestaque tipo="passeio" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <CartaoMenor tipo="transporte" />
            <CartaoMenor tipo="petsitter" />
          </View>
        </Secao>

        {ultimo && (
          <Secao titulo="Pedir de novo">
            <CartaoRepetir pedido={ultimo} />
          </Secao>
        )}

        {favoritos && favoritos.length > 0 && (
          <Secao titulo="Seus favoritos" acao={{ texto: 'Ver todos', onPress: () => router.push('/favoritos') }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 2 }}>
              {[...favoritos].reverse().slice(0, 10).map((id) => (
                <Favorito key={id} id={id} />
              ))}
            </ScrollView>
          </Secao>
        )}

        <Dica />
      </View>
    </Tela>
  );
}

/** Co-tutor: os pets e os serviços em andamento da família que acompanha (só para ver). */
function FamiliaQueAcompanho() {
  const { perfil } = useAuth();
  const { donoId, dono } = useFamiliaQueAcompanho(perfil);
  const pets = useWatch(watchMeusPets, donoId ? [donoId] : null);
  const pedidos = useWatch(watchPedidosTutor, donoId ? [donoId] : null);
  if (!donoId || !pets) return null;
  const ativos = (pedidos ?? []).filter((p) => emAndamento(p));
  return (
    <Secao titulo={`Família de ${dono?.nome.split(' ')[0] ?? '...'}`} acao={{ texto: 'Família', onPress: () => router.push('/familia') }}>
      <View style={{ backgroundColor: '#fff', borderRadius: raio.xg, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
          {pets.map((pet) => (
            <Pressable key={pet.id} onPress={() => router.push(`/pet/${pet.id}`)} style={{ alignItems: 'center', gap: 6, width: 64 }} accessibilityLabel={`Perfil de ${pet.nome}`}>
              <View style={{ borderWidth: 2, borderColor: cores.roxoClaro, borderRadius: 32, padding: 2 }}>
                <FotoPet foto={pet.foto} especie={pet.especie} tamanho={52} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: cores.texto }}>
                {pet.nome}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        {ativos.length === 0 ? (
          <Text style={{ color: cores.textoSuave, fontSize: 13 }}>Nenhum serviço em andamento. Você recebe os avisos quando houver.</Text>
        ) : (
          ativos.map((p) => <CartaoAcontecendo key={p.id} pedido={p} somenteLeitura />)
        )}
      </View>
    </Secao>
  );
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: { texto: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto }}>{titulo}</Text>
        {acao && (
          <Pressable onPress={acao.onPress} hitSlop={8}>
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>{acao.texto}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

/** Cartão branco sobre o cabeçalho: fotos dos pets e atalho para cadastrar outro. */
function CartaoPets({ pets }: { pets: Pet[] | undefined }) {
  return (
    <View
      style={{
        marginHorizontal: 20,
        marginTop: -40,
        backgroundColor: '#fff',
        borderRadius: raio.xg,
        padding: 14,
        borderWidth: 1,
        borderColor: cores.borda,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
      }}>
      {pets && pets.length === 0 ? (
        <Pressable onPress={() => router.push('/pet/novo')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="button">
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="paw" size={24} color={cores.primaria} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 15 }}>Cadastre seu pet</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>Leva um minuto e deixa os pedidos mais rápidos.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
        </Pressable>
      ) : (
        <>
          <Text style={{ fontSize: 12, fontWeight: '700', color: cores.primaria, textTransform: 'uppercase', marginBottom: 10 }}>Meus pets</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
            {(pets ?? []).map((pet) => (
              <Pressable key={pet.id} onPress={() => router.push(`/pet/${pet.id}`)} style={{ alignItems: 'center', gap: 6, width: 64 }} accessibilityLabel={`Perfil de ${pet.nome}`}>
                <View style={{ borderWidth: 2, borderColor: cores.primariaClara, borderRadius: 32, padding: 2 }}>
                  <FotoPet foto={pet.foto} especie={pet.especie} tamanho={52} />
                </View>
                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: cores.texto }}>
                  {pet.nome}
                </Text>
              </Pressable>
            ))}
            <Pressable onPress={() => router.push('/pet/novo')} style={{ alignItems: 'center', gap: 6, width: 64 }} accessibilityLabel="Cadastrar outro pet">
              <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderStyle: 'dashed', borderColor: cores.borda, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="add" size={26} color={cores.primaria} />
              </View>
              <Text style={{ fontSize: 13, color: cores.textoSuave }}>Adicionar</Text>
            </Pressable>
          </ScrollView>
        </>
      )}
    </View>
  );
}

/** Passeio: cartão grande em gradiente, com o ícone animado. */
function CartaoDestaque({ tipo }: { tipo: TipoServico }) {
  const v = visualServico[tipo];
  const s = servicos[tipo];
  return (
    <Pressable onPress={() => abrirServico(tipo)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
      <LinearGradient colors={v.gradiente} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 18, gap: 14, overflow: 'hidden' }}>
        {/* Patinhas de fundo */}
        <Ionicons name="paw" size={120} color="rgba(255,255,255,0.08)" style={{ position: 'absolute', right: -18, bottom: -26, transform: [{ rotate: '-20deg' }] }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {s.icone(v.cor)}
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{s.titulo}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.9)', marginTop: 2 }}>{s.desc}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Etiqueta icone="time-outline" texto="30 min a 4 h" />
            <Etiqueta icone="repeat" texto="Toda semana" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
            <Text style={{ color: v.cor, fontWeight: '800' }}>Pedir</Text>
            <Ionicons name="arrow-forward" size={16} color={v.cor} />
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function Etiqueta({ icone, texto }: { icone: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 }}>
      <Ionicons name={icone} size={12} color="#fff" />
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>{texto}</Text>
    </View>
  );
}

/** Transporte e pet sitter: cartões lado a lado. */
function CartaoMenor({ tipo }: { tipo: TipoServico }) {
  const v = visualServico[tipo];
  const s = servicos[tipo];
  return (
    <Pressable onPress={() => abrirServico(tipo)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.9 : 1 })}>
      <LinearGradient colors={v.gradiente} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 16, gap: 12, minHeight: 168, overflow: 'hidden' }}>
        {s.icone(v.cor)}
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>{s.titulo}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 13, marginTop: 2 }}>{s.desc}</Text>
        </View>
        <View style={{ position: 'absolute', top: 14, right: 14, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-forward" size={16} color="#fff" />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

/** Atalho de um favorito: foto e primeiro nome; toque abre o perfil. */
function Favorito({ id }: { id: string }) {
  const p = useWatch(watchPerfil, [id]);
  if (!p) return null;
  return (
    <Pressable onPress={() => router.push(`/prestador-perfil/${id}`)} style={{ alignItems: 'center', gap: 4, width: 64 }} accessibilityLabel={p.nome}>
      <View>
        <Avatar foto={p.foto} nome={p.nome} tamanho={56} />
        <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: '#fff', borderRadius: 10, padding: 2 }}>
          <Ionicons name="heart" size={14} color={cores.perigo} />
        </View>
      </View>
      <Text numberOfLines={1} style={{ fontSize: 12, color: cores.texto }}>
        {p.nome.split(' ')[0]}
      </Text>
    </Pressable>
  );
}

/** "Pedir de novo": resumo do último serviço concluído + botão compacto. */
function CartaoRepetir({ pedido }: { pedido: Pedido }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12 }}>
      <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={48} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', color: cores.texto }} numberOfLines={1}>
          {tituloPedido(pedido)}
        </Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
          com {pedido.prestadorNome.split(' ')[0]} · {brl(pedido.valor)}
        </Text>
      </View>
      <Pressable
        onPress={() => router.push(repetirPedido(pedido))}
        accessibilityRole="button"
        accessibilityLabel="Repetir pedido"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primaria, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.85 : 1 })}>
        <Ionicons name="repeat" size={16} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '700' }}>Repetir</Text>
      </Pressable>
    </View>
  );
}

/** Dica no fim da tela: apresenta o passeio recorrente. */
function Dica() {
  return (
    <Pressable
      onPress={() => abrirServico('passeio')}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: cores.avisoClaro, borderRadius: raio.g, padding: 14 }}
      accessibilityRole="button">
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="bulb-outline" size={20} color={cores.aviso} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>Passeio toda semana?</Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13, lineHeight: 18 }}>No pedido de passeio, ligue “Repetir toda semana” e marque todos de uma vez.</Text>
      </View>
    </Pressable>
  );
}
