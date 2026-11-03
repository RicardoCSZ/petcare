import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CabecalhoInicio } from '@/components/cabecalho-inicio';
import { CartaoPedido, tituloPedido } from '@/components/cartao-pedido';
import { Carregando, Tela, cores, raio, type NomeIcone } from '@/components/ui';
import { FotoPet, SeloStatus, visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosPrestador } from '@/lib/api';
import { ativo, brl, dividirValor, hora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { watchPagamentosAtivos } from '@/lib/pagamentos';
import type { Pedido } from '@/lib/types';

const mesmoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Hoje, 14:30" · "Amanhã, 08:00" · "sex 17/10, 18:00" */
function quando(p: Pedido) {
  const d = p.agendadoPara.toDate();
  const hoje = new Date();
  const amanha = new Date();
  amanha.setDate(hoje.getDate() + 1);
  const dia = mesmoDia(d, hoje) ? 'Hoje' : mesmoDia(d, amanha) ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return `${dia}, ${hora(p.agendadoPara)}`;
}

/** Início do prestador. */
export default function InicioPrestador() {
  const { user, perfil } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  const pagamentosAtivos = useWatch(watchPagamentosAtivos, []);
  if (!pedidos || !perfil) return <Carregando />;

  const agora = new Date();
  const novos = pedidos.filter((p) => p.status === 'aguardando');
  const confirmados = pedidos
    .filter((p) => p.status !== 'aguardando' && ativo(p.status))
    .sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis());
  const proximo = confirmados[0];
  const hoje = confirmados.filter((p) => mesmoDia(p.agendadoPara.toDate(), agora));
  const concluidos = pedidos.filter((p) => p.status === 'concluido');
  const ganhoTotal = concluidos.reduce((s, p) => s + dividirValor(p.valor).prestador, 0);
  const ganhoMes = concluidos
    .filter((p) => {
      const d = p.agendadoPara.toDate();
      return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    })
    .reduce((s, p) => s + dividirValor(p.valor).prestador, 0);

  // Oferece transporte mas CNH/CRLV ainda não aprovados: não aparece para os tutores.
  const semTransporte = !!perfil.servicos?.includes('transporte') && !perfil.transporteOk;
  // Pagamentos pelo app ligados e sem conta bancária: não consegue aceitar pedidos.
  const semConta = !!pagamentosAtivos && !perfil.recebimentoOk;

  return (
    <Tela semPadding>
      <CabecalhoInicio
        nome={perfil.nome}
        subtitulo={
          novos.length
            ? `Você tem ${novos.length} ${novos.length === 1 ? 'pedido aguardando' : 'pedidos aguardando'} resposta.`
            : hoje.length
              ? `Hoje: ${hoje.length} ${hoje.length === 1 ? 'serviço' : 'serviços'}. Bom trabalho!`
              : 'Veja suas solicitações e agenda do dia.'
        }
        espacoAbaixo={58}
      />

      {/* Números, sobre o cabeçalho */}
      <View
        style={{
          flexDirection: 'row',
          marginHorizontal: 20,
          marginTop: -40,
          backgroundColor: '#fff',
          borderRadius: raio.xg,
          paddingVertical: 14,
          borderWidth: 1,
          borderColor: cores.borda,
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        }}>
        {[
          { valor: String(novos.length), rotulo: 'Novos', cor: novos.length ? cores.aviso : cores.texto },
          { valor: String(confirmados.length), rotulo: 'Agendados', cor: cores.texto },
          { valor: perfil.avaliacoes ? (perfil.avaliacao ?? 0).toFixed(1).replace('.', ',') : '–', rotulo: 'Avaliação', cor: cores.texto },
        ].map((n, i) => (
          <View key={n.rotulo} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: cores.borda }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: n.cor }}>{n.valor}</Text>
            <Text style={{ fontSize: 12, color: cores.textoSuave }}>{n.rotulo}</Text>
          </View>
        ))}
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 22 }}>
        {/* Pendências do cadastro */}
        {(!perfil.agenda || !perfil.verificado || semTransporte || semConta) && (
          <View style={{ gap: 10 }}>
            {!perfil.agenda && (
              <Aviso
                icone="calendar-outline"
                titulo="Configure sua agenda"
                texto="Sem dias e horários, você não aparece como disponível."
                rota="/prestador/agenda"
              />
            )}
            {semConta && (
              <Aviso
                icone="wallet-outline"
                titulo="Cadastre a conta para receber"
                texto="Os tutores pagam pelo app. Sem conta bancária você não aceita pedidos."
                rota="/recebimento"
              />
            )}
            {semTransporte && (
              <Aviso
                icone="car-sport-outline"
                titulo="Libere o transporte"
                texto="Envie a CNH e o documento do carro (CRLV). Sem eles, você não recebe pedidos de transporte."
                rota="/documentos"
              />
            )}
            {!perfil.verificado && (
              <Aviso
                icone="shield-checkmark-outline"
                titulo="Ganhe o selo de verificado"
                texto="Prestadores verificados aparecem primeiro para os tutores."
                rota="/documentos"
              />
            )}
          </View>
        )}

        {proximo && (
          <Secao titulo="Próximo serviço">
            <CartaoProximo pedido={proximo} />
          </Secao>
        )}

        <Secao titulo={`Novas solicitações${novos.length ? ` (${novos.length})` : ''}`}>
          {novos.length === 0 ? (
            <Vazio icone="file-tray-outline" texto="Nenhuma solicitação nova. Mantenha a agenda em dia para receber pedidos." />
          ) : (
            novos.map((p) => <CartaoPedido key={p.id} pedido={p} visao="prestador" />)
          )}
        </Secao>

        {hoje.length > 0 && (
          <Secao titulo="Hoje">
            <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
              {hoje.map((p, i) => (
                <Pressable
                  key={p.id}
                  onPress={() => router.push(`/pedido/${p.id}`)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: cores.borda,
                    backgroundColor: pressed ? cores.fundo : '#fff',
                  })}>
                  <Text style={{ width: 48, fontWeight: '800', color: cores.primaria }}>{hora(p.agendadoPara)}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: cores.texto }} numberOfLines={1}>
                      {tituloPedido(p)}
                    </Text>
                    <Text style={{ fontSize: 12, color: cores.textoSuave }} numberOfLines={1}>
                      {p.bairro}
                    </Text>
                  </View>
                  <SeloStatus status={p.status} />
                </Pressable>
              ))}
            </View>
          </Secao>
        )}

        {/* Ganhos */}
        <LinearGradient colors={['#2E9A6E', '#1E7A5C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 18, flexDirection: 'row', overflow: 'hidden' }}>
          <Ionicons name="paw" size={120} color="rgba(255,255,255,0.08)" style={{ position: 'absolute', left: '42%', bottom: -34, transform: [{ rotate: '-20deg' }] }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>Ganhos neste mês</Text>
            <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{brl(ganhoMes)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', justifyContent: 'flex-end', gap: 2 }}>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Total recebido</Text>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{brl(ganhoTotal)}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>
              {concluidos.length} {concluidos.length === 1 ? 'serviço' : 'serviços'}
            </Text>
          </View>
        </LinearGradient>

        {/* Atalhos */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Atalho icone="calendar" texto="Agenda" cor={cores.primaria} fundo={cores.primariaClara} rota="/prestador/agenda" />
          <Atalho icone="time" texto="Histórico" cor={cores.azul} fundo={cores.azulClaro} rota="/prestador/historico" />
          <Atalho icone="star" texto="Avaliações" cor={cores.estrela} fundo={cores.avisoClaro} rota={`/avaliacoes/${user!.uid}`} />
        </View>
      </View>
    </Tela>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: cores.texto }}>{titulo}</Text>
      {children}
    </View>
  );
}

/** Próximo serviço confirmado, em destaque na cor do serviço. */
function CartaoProximo({ pedido }: { pedido: Pedido }) {
  const v = visualServico[pedido.tipo];
  return (
    <Pressable onPress={() => router.push(`/pedido/${pedido.id}`)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
      <LinearGradient colors={v.gradiente} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: raio.xg, padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ borderWidth: 3, borderColor: '#fff', borderRadius: 32 }}>
            <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={54} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
              {tituloPedido(pedido)}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.9)', marginTop: 2 }} numberOfLines={1}>
              {pedido.tutorNome.split(' ')[0]} · {pedido.bairro}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Ionicons name="time-outline" size={15} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '700' }}>{quando(pedido)}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
            <Text style={{ color: v.cor, fontWeight: '800' }}>Abrir</Text>
            <Ionicons name="arrow-forward" size={16} color={v.cor} />
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function Aviso({ icone, titulo, texto, rota }: { icone: NomeIcone; titulo: string; texto: string; rota: Href }) {
  return (
    <Pressable
      onPress={() => router.push(rota)}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: cores.avisoClaro, borderRadius: raio.g, padding: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={20} color={cores.aviso} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>{titulo}</Text>
        <Text style={{ color: cores.textoSuave, fontSize: 13, lineHeight: 18 }}>{texto}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}

function Vazio({ icone, texto }: { icone: NomeIcone; texto: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, borderStyle: 'dashed', padding: 20 }}>
      <Ionicons name={icone} size={28} color={cores.textoSuave} />
      <Text style={{ color: cores.textoSuave, textAlign: 'center', lineHeight: 20 }}>{texto}</Text>
    </View>
  );
}

function Atalho({ icone, texto, cor, fundo, rota }: { icone: NomeIcone; texto: string; cor: string; fundo: string; rota: Href }) {
  return (
    <Pressable
      onPress={() => router.push(rota)}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#fff',
        borderRadius: raio.g,
        borderWidth: 1,
        borderColor: cores.borda,
        paddingVertical: 14,
        opacity: pressed ? 0.8 : 1,
      })}>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={20} color={cor} />
      </View>
      <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 13 }}>{texto}</Text>
    </Pressable>
  );
}
