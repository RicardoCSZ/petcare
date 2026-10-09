import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CabecalhoInicio } from '@/components/cabecalho-inicio';
import { CartaoPedido, tituloPedido } from '@/components/cartao-pedido';
import { Avatar, Botao, Cartao, Link, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { IconePasseioAnimado } from '@/components/icone-passeio';
import { IconePetSitterAnimado } from '@/components/icone-petsitter';
import { IconeTransporteAnimado } from '@/components/icone-transporte';
import { FotoPet, visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { watchMeusPets, watchPedidosTutor, watchPerfil } from '@/lib/api';
import { watchFavoritos } from '@/lib/favoritos';
import { limparModelo, repetirPedido } from '@/lib/repetir';
import { ativo, brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import type { Pedido, TipoServico } from '@/lib/types';

const servicos: { tipo: TipoServico; titulo: string; desc: string; rota: Href }[] = [
  { tipo: 'passeio', titulo: 'Passear com meu pet', desc: 'Seu pet em boas mãos', rota: '/solicitar/passeio' },
  { tipo: 'transporte', titulo: 'Levar meu pet\nao Pet Shop', desc: 'Transporte seguro', rota: '/solicitar/petshop' },
  { tipo: 'petsitter', titulo: 'Cuidar do meu pet', desc: 'Pet sitter confiável', rota: '/solicitar/petsitter' },
];

/** Tela 3 — Início do tutor. */
export default function InicioTutor() {
  const { user, perfil } = useAuth();
  const pets = useWatch(watchMeusPets, user ? [user.uid] : null);
  const pedidos = useWatch(watchPedidosTutor, user ? [user.uid] : null);
  const favoritos = useWatch(watchFavoritos, user ? [user.uid] : null);
  const ativos = pedidos?.filter((p) => ativo(p.status)) ?? [];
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
              : 'Como podemos ajudar hoje?'
        }
        avisos={ativos.length + paraAvaliar}
        rotaAvisos="/tutor/servicos"
      />
      <View style={{ padding: 20, gap: 16 }}>

      {ativos.slice(0, 2).map((p) => (
        <CartaoPedido key={p.id} pedido={p} visao="tutor" />
      ))}
      {ativos.length > 2 && <Link onPress={() => router.push('/tutor/servicos')}>Ver todos os {ativos.length} serviços em andamento</Link>}

      {ultimo && <CartaoRepetir pedido={ultimo} />}

      {servicos.map((s) => {
        const v = visualServico[s.tipo];
        return (
          <Pressable
            key={s.tipo}
            onPress={() => {
              limparModelo(); // pedido novo, não repetição
              router.push(s.rota);
            }} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <LinearGradient colors={v.gradiente} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {s.tipo === 'passeio' ? (
                <IconePasseioAnimado cor={v.cor} />
              ) : s.tipo === 'transporte' ? (
                <IconeTransporteAnimado cor={v.cor} />
              ) : s.tipo === 'petsitter' ? (
                <IconePetSitterAnimado cor={v.cor} />
              ) : (
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={v.icone} size={26} color={v.cor} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>{s.titulo}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{s.desc}</Text>
              </View>
              <Ionicons name="arrow-forward" size={22} color="#fff" />
            </LinearGradient>
          </Pressable>
        );
      })}

      {favoritos && favoritos.length > 0 && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Subtitulo>Seus favoritos</Subtitulo>
            <Link onPress={() => router.push('/favoritos')}>Ver todos</Link>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {[...favoritos].reverse().slice(0, 10).map((id) => (
              <Favorito key={id} id={id} />
            ))}
          </ScrollView>
        </View>
      )}

      <Subtitulo>Meus Pets</Subtitulo>
      {pets?.map((pet) => (
        <Cartao key={pet.id} onPress={() => router.push(`/pet/${pet.id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <FotoPet foto={pet.foto} especie={pet.especie} tamanho={64} raio={14} />
            <View style={{ flex: 1, gap: 2 }}>
              <Texto negrito>{pet.nome}</Texto>
              <Texto suave tamanho={13}>
                {pet.raca} · {pet.idadeAnos} {pet.idadeAnos === 1 ? 'ano' : 'anos'}
              </Texto>
              <Text style={{ color: cores.primaria, fontWeight: '700', marginTop: 4 }}>Ver perfil</Text>
            </View>
          </View>
        </Cartao>
      ))}
      <Botao
        titulo={pets?.length ? 'Adicionar outro pet' : 'Cadastrar meu primeiro pet'}
        variante="secundario"
        icone={<Ionicons name="add" size={20} color={cores.primaria} />}
        onPress={() => router.push('/pet/novo')}
      />
      </View>
    </Tela>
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

/** "Repetir último pedido": resumo do último serviço concluído + botão. */
function CartaoRepetir({ pedido }: { pedido: Pedido }) {
  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={48} />
        <View style={{ flex: 1 }}>
          <Texto suave tamanho={12}>
            Seu último pedido
          </Texto>
          <Texto negrito>{tituloPedido(pedido)}</Texto>
          <Texto suave tamanho={13}>
            com {pedido.prestadorNome.split(' ')[0]} · {brl(pedido.valor)}
          </Texto>
        </View>
      </View>
      <Botao
        titulo="Repetir pedido"
        icone={<Ionicons name="repeat" size={18} color="#fff" />}
        onPress={() => router.push(repetirPedido(pedido))}
      />
    </Cartao>
  );
}
