import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MESES } from '@/components/calendario';
import { ItemAvaliacao, ResumoAvaliacoes } from '@/components/lista-avaliacoes';
import { Carregando, Cartao, Subtitulo, Tela, Texto, cores, raio, type NomeIcone } from '@/components/ui';
import { visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { watchPedidosPrestador, watchReviews } from '@/lib/api';
import { numerosDoMes, textoMinutos, ultimosMeses, type Mes } from '@/lib/desempenho';
import { brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { emDestaque } from '@/lib/indicacao';
import type { TipoServico } from '@/lib/types';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ALTURA_GRAFICO = 120;

/** Painel de desempenho do prestador: ganhos dos últimos 6 meses e os números do mês escolhido. */
export default function Desempenho() {
  const { user, perfil } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  const reviews = useWatch(watchReviews, user ? [user.uid] : null);
  const [agora] = useState(() => new Date());
  const meses = ultimosMeses(agora);
  const [escolhido, setEscolhido] = useState<Mes>(meses[meses.length - 1]);
  const [verTodasAv, setVerTodasAv] = useState(false);

  if (!pedidos || !reviews || !perfil) return <Carregando />;

  const porMes = meses.map((m) => numerosDoMes(pedidos, reviews, m));
  const n = porMes.find((x) => x.ano === escolhido.ano && x.mes === escolhido.mes) ?? porMes[porMes.length - 1];
  const anterior = porMes[porMes.indexOf(n) - 1];
  const maior = Math.max(1, ...porMes.map((x) => x.ganhos));
  const variacao = anterior?.ganhos ? Math.round(((n.ganhos - anterior.ganhos) / anterior.ganhos) * 100) : null;

  const dicas: { icone: NomeIcone; texto: string; rota?: '/documentos' | '/indicacao' | '/prestador/agenda' | '/prestador/perfil' }[] = [];
  if (!perfil.verificado) dicas.push({ icone: 'shield-checkmark-outline', texto: 'Perfis verificados aparecem antes na busca. Envie seus documentos.', rota: '/documentos' });
  if (n.taxaAceite != null && n.taxaAceite < 80) dicas.push({ icone: 'checkmark-done-outline', texto: 'Aceite mais pedidos ou bloqueie na agenda os horários em que não pode atender.', rota: '/prestador/agenda' });
  if (n.respostaMin != null && n.respostaMin > 60) dicas.push({ icone: 'flash-outline', texto: 'Responder em menos de 1 hora deixa o tutor mais seguro para pedir de novo.' });
  if (n.expirados > 0) dicas.push({ icone: 'time-outline', texto: `${n.expirados} pedido(s) expiraram sem resposta. Ative as notificações para não perder pedidos.` });
  if (!perfil.foto || !perfil.bio) dicas.push({ icone: 'person-circle-outline', texto: 'Foto e uma bio caprichada aumentam as chances de ser escolhido.', rota: '/prestador/perfil' });
  if (!emDestaque(perfil, agora.getTime())) dicas.push({ icone: 'gift-outline', texto: 'Indique amigos: a cada 3 indicações válidas, 30 dias de destaque na busca.', rota: '/indicacao' });

  return (
    <Tela>
      <Cartao style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Texto suave tamanho={13}>
              Ganhos em {MESES[n.mes].toLowerCase()}
            </Texto>
            <Text style={{ fontSize: 28, fontWeight: '800', color: cores.texto }}>{brl(n.ganhos)}</Text>
          </View>
          {variacao != null && (
            <Texto tamanho={13} cor={variacao >= 0 ? cores.sucesso : cores.perigo}>
              {variacao >= 0 ? '▲' : '▼'} {Math.abs(variacao)}% vs mês anterior
            </Texto>
          )}
        </View>
        {/* Uma série só (ganhos por mês): sem legenda; toque na barra escolhe o mês. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: ALTURA_GRAFICO + 22, borderBottomWidth: 1, borderBottomColor: cores.borda }}>
          {porMes.map((x) => {
            const ativo = x === n;
            const h = x.ganhos ? Math.max(4, (x.ganhos / maior) * ALTURA_GRAFICO) : 2;
            return (
              <Pressable
                key={`${x.ano}-${x.mes}`}
                onPress={() => setEscolhido(x)}
                accessibilityRole="button"
                accessibilityLabel={`${MESES[x.mes]}: ${brl(x.ganhos)}`}
                accessibilityState={{ selected: ativo }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                {ativo && (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: cores.texto, marginBottom: 4 }} numberOfLines={1}>
                    {brl(x.ganhos).replace(',00', '')}
                  </Text>
                )}
                <View
                  style={{
                    width: '70%',
                    maxWidth: 32,
                    height: h,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: ativo ? cores.primaria : cores.primariaClara,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {porMes.map((x) => (
            <Text key={`${x.ano}-${x.mes}`} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: x === n ? cores.texto : cores.textoSuave, fontWeight: x === n ? '700' : '400' }}>
              {MESES[x.mes].slice(0, 3)}
            </Text>
          ))}
        </View>
      </Cartao>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Bloco icone="checkmark-circle-outline" valor={String(n.concluidos)} rotulo="serviços concluídos" />
        <Bloco icone="star-outline" valor={n.nota == null ? '—' : n.nota.toFixed(1).replace('.', ',')} rotulo={`nota no mês (${n.avaliacoes} avaliação${n.avaliacoes === 1 ? '' : 'ões'})`} />
        <Bloco
          icone="thumbs-up-outline"
          valor={n.taxaAceite == null ? '—' : `${n.taxaAceite}%`}
          rotulo="pedidos aceitos"
          tom={n.taxaAceite != null && n.taxaAceite < 80 ? cores.aviso : undefined}
        />
        <Bloco icone="flash-outline" valor={n.respostaMin == null ? '—' : textoMinutos(n.respostaMin)} rotulo="tempo médio de resposta" />
      </View>

      <Cartao style={{ gap: 8 }}>
        <Subtitulo>
          Pedidos em {MESES[n.mes].toLowerCase()} de {n.ano}
        </Subtitulo>
        <Linha rotulo="Recebidos" valor={String(n.recebidos)} forte />
        <Linha rotulo="Aceitos" valor={String(n.aceitos)} />
        <Linha rotulo="Recusados" valor={String(n.recusados)} />
        <Linha rotulo="Expiraram sem resposta" valor={String(n.expirados)} />
        <Linha rotulo="Cancelados pelo tutor depois do aceite" valor={String(n.canceladosDepois)} />
        {n.diaForte != null && <Linha rotulo="Dia mais procurado" valor={DIAS[n.diaForte]} />}
      </Cartao>

      {n.concluidos > 0 && (
        <Cartao style={{ gap: 8 }}>
          <Subtitulo>Concluídos por serviço</Subtitulo>
          {(Object.keys(n.porTipo) as TipoServico[])
            .filter((t) => n.porTipo[t] > 0)
            .map((t) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name={visualServico[t].icone} size={18} color={visualServico[t].cor} />
                <Text style={{ flex: 1, color: cores.texto }}>{visualServico[t].rotulo}</Text>
                <Text style={{ fontWeight: '800', color: cores.texto }}>{n.porTipo[t]}</Text>
              </View>
            ))}
        </Cartao>
      )}

      {dicas.length > 0 && (
        <Cartao style={{ gap: 10 }}>
          <Subtitulo>Dicas para receber mais pedidos</Subtitulo>
          {dicas.map((d) => (
            <Pressable key={d.texto} disabled={!d.rota} onPress={() => d.rota && router.push(d.rota)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Ionicons name={d.icone} size={20} color={cores.primaria} />
              <Text style={{ flex: 1, color: cores.texto, lineHeight: 20 }}>{d.texto}</Text>
              {d.rota && <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />}
            </Pressable>
          ))}
        </Cartao>
      )}

      {reviews.length > 0 && (
        <View style={{ gap: 8 }}>
          <Subtitulo>Avaliações dos tutores</Subtitulo>
          <ResumoAvaliacoes media={reviews.reduce((s, r) => s + r.nota, 0) / reviews.length} reviews={reviews} />
          <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, paddingHorizontal: 14 }}>
            {[...reviews]
              .sort((a, b) => (b.criadoEm?.toMillis() ?? 0) - (a.criadoEm?.toMillis() ?? 0))
              .slice(0, verTodasAv ? undefined : 5)
              .map((r, i) => (
                <View key={r.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda }}>
                  <ItemAvaliacao r={r} />
                </View>
              ))}
          </View>
          {reviews.length > 5 && !verTodasAv && (
            <Pressable onPress={() => setVerTodasAv(true)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 10 }}>
              <Text style={{ color: cores.primaria, fontWeight: '700' }}>Ver todas as {reviews.length} avaliações</Text>
            </Pressable>
          )}
        </View>
      )}

      <Texto suave centro tamanho={12}>
        Pedido conta no mês em que chegou; ganhos e concluídos, no mês em que terminaram.
      </Texto>
    </Tela>
  );
}

function Bloco({ icone, valor, rotulo, tom }: { icone: NomeIcone; valor: string; rotulo: string; tom?: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 12, gap: 4 }}>
      <Ionicons name={icone} size={20} color={cores.primaria} />
      <Text style={{ fontSize: 20, fontWeight: '800', color: tom ?? cores.texto }}>{valor}</Text>
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text style={{ color: forte ? cores.texto : cores.textoSuave, fontWeight: forte ? '700' : '400', flex: 1 }}>{rotulo}</Text>
      <Text style={{ color: cores.texto, fontWeight: '700' }}>{valor}</Text>
    </View>
  );
}
