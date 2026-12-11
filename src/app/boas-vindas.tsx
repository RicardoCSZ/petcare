import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconePasseioAnimado } from '@/components/icone-passeio';
import { IconePetSitterAnimado } from '@/components/icone-petsitter';
import { IconeTransporteAnimado } from '@/components/icone-transporte';
import { LogoMarca } from '@/components/logo-marca';
import { Botao, cores } from '@/components/ui';
import { visualServico } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { marcarApresentacaoVista } from '@/lib/api';

type Pagina = { visual: ReactNode; titulo: string; texto: string; topicos: string[] };

const circulo = (icone: keyof typeof Ionicons.glyphMap, cor: string, fundo: string) => (
  <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name={icone} size={72} color={cor} />
  </View>
);

const TUTOR: Pagina[] = [
  {
    visual: <LogoMarca tamanho={120} />,
    titulo: 'Bem-vindo ao Petrilha',
    texto: 'Cuidado e carinho para quem é da família, com gente avaliada perto de você.',
    topicos: ['Passeios de 30 min a 4 h', 'Hospedagem na casa de um cuidador', 'Transporte até o pet shop, ida e volta'],
  },
  {
    visual: <IconePasseioAnimado tamanho={150} cor={visualServico.passeio.cor} />,
    titulo: 'Acompanhe tudo ao vivo',
    texto: 'Você sabe onde e como seu pet está o tempo todo.',
    topicos: ['GPS do passeio no mapa', 'Fotos e check-in na sua porta', 'Diário da hospedagem, item a item'],
  },
  {
    visual: <IconePetSitterAnimado tamanho={150} cor={visualServico.petsitter.cor} />,
    titulo: 'A ficha do seu pet',
    texto: 'Saúde, rotina e manias num lugar só, para o cuidador saber como cuidar.',
    topicos: ['Vacinas, remédios e veterinário', 'Histórico de tudo o que foi feito', 'Relatório do mês em PDF'],
  },
  {
    visual: circulo('people', cores.roxo, cores.roxoClaro),
    titulo: 'Toda a família junto',
    texto: 'Convide quem também cuida do pet para acompanhar e receber os avisos.',
    topicos: ['Co-tutores em Perfil > Família', 'Avisos de cada etapa no celular', 'Chat direto com o cuidador'],
  },
];

const PRESTADOR: Pagina[] = [
  {
    visual: <LogoMarca tamanho={120} />,
    titulo: 'Bem-vindo ao Petrilha',
    texto: 'Receba pedidos de tutores perto de você e trabalhe nos seus horários.',
    topicos: ['Passeios, hospedagem e transporte', 'Você escolhe o que oferece e o preço', 'Sem taxa: o valor do serviço é todo seu'],
  },
  {
    visual: circulo('shield-checkmark', cores.primaria, cores.primariaClara),
    titulo: 'Ganhe o selo de verificado',
    texto: 'Tutores confiam mais em quem tem o perfil conferido pela equipe.',
    topicos: ['Envie documento, selfie e comprovantes', 'Verificados aparecem antes na busca', 'Transporte pede CNH e CRLV'],
  },
  {
    visual: <IconeTransporteAnimado tamanho={150} cor={visualServico.transporte.cor} />,
    titulo: 'Sua agenda, seus pedidos',
    texto: 'Defina dias e horários; o pedido chega e você aceita ou recusa.',
    topicos: ['Responda antes do prazo', 'Check-in e check-out no endereço', 'GPS, fotos e diário durante o serviço'],
  },
  {
    visual: circulo('bar-chart', cores.sucesso, '#E6F4EE'),
    titulo: 'Cresça no app',
    texto: 'Acompanhe seus números e apareça para mais tutores.',
    topicos: ['Painel de desempenho com ganhos', 'Avaliações dos tutores', 'Indique amigos e ganhe destaque'],
  },
];

/** Apresentação inicial (uma vez, depois do cadastro). Com ?rever=1, só mostra de novo. */
export default function BoasVindas() {
  const { user, perfil } = useAuth();
  const { rever } = useLocalSearchParams<{ rever?: string }>();
  const { width } = useWindowDimensions();
  const lista = useRef<ScrollView>(null);
  const [atual, setAtual] = useState(0);
  // Altura da área das páginas: cada página ocupa toda, com o conteúdo no meio (a web não estica sozinha).
  const [altura, setAltura] = useState(0);
  const prestador = perfil?.papel === 'prestador';
  const paginas = prestador ? PRESTADOR : TUTOR;
  const ultima = atual === paginas.length - 1;

  function ir(i: number) {
    lista.current?.scrollTo({ x: i * width, animated: true });
    setAtual(i);
  }

  function sair(destino?: Href) {
    if (!rever && user) void marcarApresentacaoVista(user.uid).catch(() => {});
    if (rever) return router.back();
    router.replace(destino ?? (prestador ? '/prestador' : '/tutor'));
  }

  return (
    <LinearGradient colors={['#FAF4EE', '#FFFFFF']} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 8, height: 40 }}>
          {!ultima && (
            <Pressable onPress={() => sair()} hitSlop={10} accessibilityRole="button">
              <Text style={{ color: cores.textoSuave, fontWeight: '700' }}>Pular</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          ref={lista}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setAtual(Math.round(e.nativeEvent.contentOffset.x / width))}
          onLayout={(e) => setAltura(e.nativeEvent.layout.height)}
          style={{ flex: 1 }}>
          {paginas.map((p) => (
            <View key={p.titulo} style={{ width, height: altura || undefined, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
              <View style={{ height: 170, alignItems: 'center', justifyContent: 'center' }}>{p.visual}</View>
              <Text style={{ fontSize: 26, fontWeight: '800', color: cores.texto, textAlign: 'center' }}>{p.titulo}</Text>
              <Text style={{ fontSize: 16, color: cores.textoSuave, textAlign: 'center', lineHeight: 23 }}>{p.texto}</Text>
              <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 4 }}>
                {p.topicos.map((t) => (
                  <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="checkmark-circle" size={20} color={cores.primaria} />
                    <Text style={{ flex: 1, fontSize: 15, color: cores.texto }}>{t}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 16 }}>
          {paginas.map((p, i) => (
            <Pressable key={p.titulo} onPress={() => ir(i)} accessibilityLabel={`Página ${i + 1} de ${paginas.length}`} hitSlop={6}>
              <View style={{ width: i === atual ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === atual ? cores.primaria : cores.borda }} />
            </Pressable>
          ))}
        </View>

        <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 10 }}>
          {!ultima ? (
            <Botao titulo="Próximo" onPress={() => ir(atual + 1)} />
          ) : rever ? (
            <Botao titulo="Fechar" onPress={() => sair()} />
          ) : prestador ? (
            <>
              <Botao titulo="Enviar meus documentos" onPress={() => sair('/documentos')} />
              <Botao titulo="Ir para o início" variante="claro" onPress={() => sair()} />
            </>
          ) : (
            <>
              <Botao titulo="Cadastrar meu pet" onPress={() => sair('/pet/novo')} />
              <Botao titulo="Ir para o início" variante="claro" onPress={() => sair()} />
            </>
          )}
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
