import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { watchMeusPets, watchPedidosPrestador, watchPedidosTutor } from '@/lib/api';
import { watchFavoritos } from '@/lib/favoritos';
import { ativo } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { confirm } from '@/lib/notify';
import { watchMeusProblemas, watchProblemasPendentes } from '@/lib/problemas';
import { watchLojasPendentes } from '@/lib/lojas';
import { watchPagamentosPorStatus } from '@/lib/pagamentos';
import { watchChamadosAbertos, watchMeusChamados } from '@/lib/suporte';
import type { Pedido } from '@/lib/types';
import { docsObrigatorios, watchDocsPendentes, watchMeusDocs } from '@/lib/verificacao';

import { Avatar, cores, raio, type NomeIcone } from './ui';

type Item = { icone: NomeIcone; titulo: string; sub?: string; rota: Href; cor?: string; badge?: number };

const semPedidos: Pedido[] = [];

/** Aba Perfil (tutor e prestador), no mesmo desenho do CareLink. */
export function MenuPerfil() {
  const { user, perfil, contato, isAdmin, logout } = useAuth();
  const uid = user?.uid;
  const prestador = perfil?.papel === 'prestador';
  const pedidos = useWatch(prestador ? watchPedidosPrestador : watchPedidosTutor, uid ? [uid] : null) ?? semPedidos;
  const favoritos = useWatch(watchFavoritos, uid && !prestador ? [uid] : null) ?? [];
  const pets = useWatch(watchMeusPets, uid && !prestador ? [uid] : null) ?? [];
  const docs = useWatch(watchMeusDocs, uid && prestador ? [uid] : null) ?? [];
  const pixParaConferir = useWatch(watchPagamentosPorStatus, isAdmin ? ['informado'] : null) ?? [];
  const docsPendentes = useWatch(watchDocsPendentes, isAdmin ? [] : null) ?? [];
  const problemas = useWatch(watchProblemasPendentes, isAdmin ? [] : null) ?? [];
  const meusProblemas = useWatch(watchMeusProblemas, uid ? [uid] : null) ?? [];
  const problemasAbertos = meusProblemas.filter((p) => p.status !== 'resolvido').length;
  const chamadosAbertos = useWatch(watchChamadosAbertos, isAdmin ? [] : null) ?? [];
  const lojasPendentes = useWatch(watchLojasPendentes, isAdmin ? [] : null) ?? [];
  const respondidos = (useWatch(watchMeusChamados, uid ? [uid] : null) ?? []).filter((c) => c.status === 'respondido').length;

  if (!perfil || !uid) return null;

  // ---- números ----
  const concluidos = pedidos.filter((p) => p.status === 'concluido');
  const emAberto = pedidos.filter((p) => ativo(p.status));
  const paraAvaliar = concluidos.filter((p) => !p.avaliado).length;
  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);
  // Horas de serviço concluído neste mês (transporte conta 1 h; hospedagem fica fora: são dias, não horas de trabalho).
  const minutosMes = concluidos
    .filter((p) => p.agendadoPara.toMillis() >= inicioMes.getTime() && !p.diarias)
    .reduce((soma, p) => soma + (p.duracaoMin ?? 60), 0);

  const numeros = prestador
    ? [
        { valor: perfil.avaliacoes ? (perfil.avaliacao ?? 0).toFixed(1).replace('.', ',') : '–', rotulo: 'Avaliação' },
        { valor: String(concluidos.length), rotulo: 'Serviços' },
        { valor: `${Math.round(minutosMes / 60)}h`, rotulo: 'Neste mês' },
      ]
    : [
        { valor: String(emAberto.length), rotulo: emAberto.length === 1 ? 'Agendado' : 'Agendados' },
        { valor: String(favoritos.length), rotulo: 'Favoritos' },
        { valor: String(paraAvaliar), rotulo: 'Para avaliar' },
      ];

  // ---- perfil completo ----
  const obrigatorios = docsObrigatorios(perfil);
  const aprovados = docs.filter((d) => d.status === 'aprovado' && obrigatorios.includes(d.tipo)).length;
  const recusados = docs.filter((d) => d.status === 'recusado').length;
  const checagem: { feito: boolean; titulo: string; rota: Href }[] = prestador
    ? [
        { feito: !!perfil.foto, titulo: 'Foto de perfil', rota: '/meus-dados' },
        { feito: !!contato?.cep, titulo: 'Região de atendimento (CEP)', rota: '/meus-dados' },
        { feito: !!perfil.bio, titulo: 'Texto "Sobre você"', rota: '/meus-dados' },
        { feito: !!perfil.agenda, titulo: 'Dias e horários de atendimento', rota: '/prestador/agenda' },
        { feito: !!perfil.verificado, titulo: 'Documentos aprovados (selo Verificado)', rota: '/documentos' },
      ]
    : [
        { feito: !!perfil.foto, titulo: 'Sua foto', rota: '/meus-dados' },
        { feito: !!contato?.cep && !!contato?.numero, titulo: 'Endereço com CEP e número', rota: '/meus-dados' },
        { feito: pets.length > 0, titulo: 'Cadastre seu pet', rota: '/pet/novo' },
        { feito: pets.length > 0 && pets.every((p) => !!p.foto), titulo: 'Foto do pet', rota: pets[0] ? `/pet/${pets.find((p) => !p.foto)?.id ?? pets[0].id}` : '/pet/novo' },
      ];
  const feitos = checagem.filter((c) => c.feito).length;
  const faltando = checagem.filter((c) => !c.feito);

  // ---- menu ----
  const taxa = (perfil.aceitos ?? 0) + (perfil.semResposta ?? 0);
  const conta: Item[] = [
    { icone: 'person-outline', titulo: 'Meus dados', sub: prestador ? 'Contato, região, serviços e preços' : 'Contato e endereço', rota: '/meus-dados' },
    ...(prestador
      ? ([
          {
            icone: 'document-text-outline',
            titulo: 'Documentos e verificação',
            sub: perfil.verificado ? 'Perfil verificado' : recusados ? `${recusados} recusado(s) · reenvie` : `${aprovados} de ${obrigatorios.length} aprovados`,
            rota: '/documentos',
            cor: perfil.verificado ? cores.primaria : recusados ? cores.perigo : cores.aviso,
          },
          {
            icone: 'speedometer-outline',
            titulo: 'Taxa de resposta',
            sub: taxa ? `Respondeu ${Math.round(((perfil.aceitos ?? 0) / taxa) * 100)}% dos pedidos · ${perfil.semResposta ?? 0} sem resposta` : 'Aparece depois dos primeiros pedidos',
            rota: `/prestador-perfil/${uid}`,
            cor: cores.azul,
          },
          {
            icone: 'star-outline',
            titulo: 'Avaliações recebidas',
            sub: perfil.avaliacoes
              ? `${(perfil.avaliacao ?? 0).toFixed(1).replace('.', ',')} · ${perfil.avaliacoes} ${perfil.avaliacoes === 1 ? 'avaliação' : 'avaliações'}`
              : 'Nenhuma ainda',
            rota: `/avaliacoes/${uid}`,
            cor: cores.estrela,
          },
        ] as Item[])
      : []),
  ];
  const atividade: Item[] = prestador
    ? [
        { icone: 'calendar-outline', titulo: 'Minha agenda', sub: 'Dias, horários e folgas', rota: '/prestador/agenda', cor: cores.primaria },
        { icone: 'bar-chart-outline', titulo: 'Meu desempenho', sub: 'Ganhos, aceite, nota e dicas', rota: '/desempenho', cor: cores.sucesso },
        { icone: 'time-outline', titulo: 'Histórico de serviços', sub: `${concluidos.length} concluído(s) · ${emAberto.length} em aberto`, rota: '/prestador/historico', cor: cores.azul },
      ]
    : [
        {
          icone: 'paw-outline',
          titulo: 'Meus serviços',
          sub: paraAvaliar ? `${emAberto.length} em aberto · ${paraAvaliar} para avaliar` : `${emAberto.length} em aberto`,
          rota: '/tutor/servicos',
          cor: cores.azul,
          badge: paraAvaliar,
        },
        { icone: 'heart-outline', titulo: 'Meus pets', sub: `${pets.length} cadastrado(s)`, rota: '/tutor/pets', cor: cores.primaria },
        { icone: 'star-outline', titulo: 'Favoritos', sub: `${favoritos.length} prestador(es) salvos`, rota: '/favoritos', cor: cores.perigo },
        { icone: 'people-outline', titulo: 'Família', sub: 'Co-tutores que acompanham seus pets', rota: '/familia', cor: cores.roxo },
      ];
  const suporte: Item[] = [
    ...(isAdmin
      ? ([
          {
            icone: 'shield-checkmark-outline',
            titulo: 'Verificar documentos',
            sub: docsPendentes.length ? `${docsPendentes.length} aguardando análise` : 'Nada pendente',
            rota: '/admin',
            badge: docsPendentes.length,
          },
          {
            icone: 'flag-outline',
            titulo: 'Problemas relatados',
            sub: problemas.length ? `${problemas.length} pendente(s)` : 'Nada pendente',
            rota: '/admin-problemas',
            cor: cores.perigo,
            badge: problemas.length,
          },
          {
            icone: 'storefront-outline',
            titulo: 'Lojas para aprovar',
            sub: lojasPendentes.length ? `${lojasPendentes.length} aguardando análise` : 'Nada pendente',
            rota: '/admin-lojas',
            cor: cores.azul,
            badge: lojasPendentes.length,
          },
          { icone: 'stats-chart-outline', titulo: 'Painel e relatório', sub: 'Números do mês e planilha para o contador', rota: '/admin-painel', cor: cores.azul },
          {
            icone: 'cash-outline',
            titulo: 'Pagamentos',
            sub: pixParaConferir.length ? `${pixParaConferir.length} Pix para conferir` : 'Repasses e devoluções',
            rota: '/admin-pagamentos',
            cor: cores.sucesso,
            badge: pixParaConferir.length,
          },
          {
            icone: 'help-buoy-outline',
            titulo: 'Fila do suporte',
            sub: chamadosAbertos.length ? `${chamadosAbertos.length} aguardando resposta` : 'Nada pendente',
            rota: '/admin-suporte',
            cor: cores.azul,
            badge: chamadosAbertos.length,
          },
        ] as Item[])
      : []),
    ...(prestador
      ? ([{ icone: 'wallet-outline', titulo: 'Recebimentos', sub: 'Conta bancária para receber pelo app', rota: '/recebimento', cor: cores.primaria }] as Item[])
      : []),
    ...(!prestador && perfil?.papel === 'tutor'
      ? ([{ icone: 'albums-outline', titulo: 'Meus pacotes', sub: 'Passeios pagos com desconto', rota: '/pacotes', cor: cores.sucesso }] as Item[])
      : []),
    { icone: 'chatbubbles-outline', titulo: 'Respostas rápidas', sub: 'Mensagens prontas para o chat', rota: '/respostas-rapidas', cor: cores.roxo },
    {
      icone: 'gift-outline',
      titulo: 'Indique e ganhe',
      sub: prestador ? 'Indicações viram destaque na busca' : 'Convide amigos para o Petrilha',
      rota: '/indicacao',
      cor: cores.aviso,
    },
    { icone: 'help-circle-outline', titulo: 'Central de ajuda', sub: 'Dúvidas frequentes', rota: '/ajuda' },
    {
      icone: 'help-buoy-outline',
      titulo: 'Fale com a gente',
      sub: respondidos ? `${respondidos} resposta(s) da equipe` : 'Abrir um chamado com o suporte',
      rota: '/suporte',
      cor: cores.azul,
      badge: respondidos,
    },
    ...(meusProblemas.length
      ? ([
          {
            icone: 'flag-outline',
            titulo: 'Meus relatos de problema',
            sub: problemasAbertos ? `${problemasAbertos} em andamento` : `${meusProblemas.length} resolvido(s)`,
            rota: '/meus-problemas',
            cor: cores.perigo,
          },
        ] satisfies Item[])
      : []),
    { icone: 'chatbubbles-outline', titulo: 'Conversas', sub: 'Chat com tutores e prestadores', rota: '/conversas', cor: cores.roxo },
    { icone: 'document-lock-outline', titulo: 'Termos e privacidade', sub: 'Regras de uso e como tratamos seus dados', rota: '/termos' },
    { icone: 'settings-outline', titulo: 'Configurações', sub: 'Senha, notificações e conta', rota: '/configuracoes', cor: cores.textoSuave },
  ];

  async function sair() {
    if (await confirm('Sair', 'Deseja sair da sua conta?', 'Sair')) {
      await logout();
      router.replace('/login');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        {/* Cabeçalho */}
        <SafeAreaView edges={['top']} style={{ backgroundColor: cores.primaria, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
          <View style={{ padding: 20, paddingBottom: 54, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Pressable onPress={() => router.push('/meus-dados')} accessibilityLabel="Trocar foto" style={{ borderWidth: 3, borderColor: '#fff', borderRadius: 44 }}>
                <Avatar foto={perfil.foto} nome={perfil.nome} tamanho={76} />
              </Pressable>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }} numberOfLines={1}>
                  {perfil.nome}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Selo>{prestador ? 'Prestador' : 'Tutor'}</Selo>
                  {prestador && perfil.verificado ? <Selo icone="shield-checkmark">Verificado</Selo> : null}
                  {isAdmin ? <Selo icone="key-outline">Admin</Selo> : null}
                </View>
                {perfil.bairro || perfil.cidade ? (
                  <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }} numberOfLines={1}>
                    {[perfil.bairro, perfil.cidade].filter(Boolean).join(', ')}
                  </Text>
                ) : null}
              </View>
            </View>
            <Pressable
              onPress={() => router.push(prestador ? `/prestador-perfil/${uid}` : '/meus-dados')}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                borderWidth: 1.5,
                borderColor: 'rgba(255,255,255,0.7)',
                borderRadius: 999,
                paddingVertical: 8,
                backgroundColor: pressed ? 'rgba(255,255,255,0.15)' : 'transparent',
              })}>
              <Ionicons name={prestador ? 'eye-outline' : 'create-outline'} size={16} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700' }}>{prestador ? 'Ver como os tutores me veem' : 'Editar meus dados'}</Text>
            </Pressable>
          </View>
        </SafeAreaView>

        {/* Números, sobre o cabeçalho */}
        <View
          style={{
            flexDirection: 'row',
            marginHorizontal: 20,
            marginTop: -36,
            backgroundColor: '#fff',
            borderRadius: raio.g,
            paddingVertical: 14,
            borderWidth: 1,
            borderColor: cores.borda,
          }}>
          {numeros.map((n, i) => (
            <View key={n.rotulo} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: cores.borda }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{n.valor}</Text>
              <Text style={{ fontSize: 12, color: cores.textoSuave }}>{n.rotulo}</Text>
            </View>
          ))}
        </View>

        {/* Perfil completo */}
        {faltando.length ? (
          <View style={{ marginHorizontal: 20, marginTop: 16, backgroundColor: '#fff', borderRadius: raio.g, padding: 14, gap: 10, borderWidth: 1, borderColor: cores.borda }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: cores.texto }}>Complete seu perfil</Text>
              <Text style={{ fontWeight: '700', color: cores.primaria }}>{Math.round((feitos / checagem.length) * 100)}%</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: cores.primariaClara, overflow: 'hidden' }}>
              <View style={{ width: `${(feitos / checagem.length) * 100}%`, height: '100%', backgroundColor: cores.primaria }} />
            </View>
            <Text style={{ color: cores.textoSuave, fontSize: 12 }}>
              {prestador ? 'Perfis completos recebem mais pedidos.' : 'Com tudo preenchido, o prestador chega preparado.'}
            </Text>
            {faltando.slice(0, 3).map((f) => (
              <Pressable key={f.titulo} onPress={() => router.push(f.rota)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="add-circle-outline" size={18} color={cores.primaria} />
                <Text style={{ flex: 1, color: cores.texto }}>{f.titulo}</Text>
                <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <Grupo titulo="Conta" itens={conta} />
        <Grupo titulo={prestador ? 'Trabalho' : 'Atividade'} itens={atividade} />
        <Grupo titulo="Suporte" itens={suporte} />

        <Pressable
          onPress={sair}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginHorizontal: 20,
            marginTop: 20,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingVertical: 14,
            borderRadius: raio.g,
            borderWidth: 1,
            borderColor: cores.perigoClaro,
            backgroundColor: pressed ? cores.perigoClaro : '#fff',
          })}>
          <Ionicons name="log-out-outline" size={20} color={cores.perigo} />
          <Text style={{ color: cores.perigo, fontWeight: '700' }}>Sair da conta</Text>
        </Pressable>
        <Text style={{ textAlign: 'center', color: cores.textoSuave, fontSize: 12, marginTop: 14 }}>Petrilha v{Constants.expoConfig?.version ?? '1.0.0'}</Text>
      </ScrollView>
    </View>
  );
}

function Selo({ children, icone }: { children: ReactNode; icone?: NomeIcone }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      {icone ? <Ionicons name={icone} size={12} color="#fff" /> : null}
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{children}</Text>
    </View>
  );
}

function Grupo({ titulo, itens }: { titulo: string; itens: Item[] }) {
  if (!itens.length) return null;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 20 }}>
      <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13, textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 }}>{titulo}</Text>
      <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
        {itens.map((item, i) => (
          <Linha key={item.titulo} item={item} primeira={i === 0} />
        ))}
      </View>
    </View>
  );
}

function Linha({ item, primeira }: { item: Item; primeira: boolean }) {
  const cor = item.cor ?? cores.primaria;
  return (
    <Pressable
      onPress={() => router.push(item.rota)}
      accessibilityRole="button"
      accessibilityLabel={item.sub ? `${item.titulo}, ${item.sub}` : item.titulo}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderTopWidth: primeira ? 0 : 1,
        borderTopColor: cores.borda,
        backgroundColor: pressed ? cores.fundo : '#fff',
      })}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: `${cor}1A`, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={item.icone} size={20} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, color: cores.texto, fontWeight: '600' }}>{item.titulo}</Text>
        {item.sub ? (
          <Text style={{ fontSize: 12, color: cores.textoSuave, marginTop: 1 }} numberOfLines={1}>
            {item.sub}
          </Text>
        ) : null}
      </View>
      {item.badge ? (
        <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{item.badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={cores.textoSuave} />
    </Pressable>
  );
}
