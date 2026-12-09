import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { agendamentoAtivo, watchAgendamentosLoja } from '@/lib/agendamentos';
import { watchPedidosLoja } from '@/lib/api';
import { naoLida, watchConversas } from '@/lib/chat';
import { statusFinais } from '@/lib/format';
import { ehNovo, useAgendaVistaEm } from '@/lib/novidades-loja';
import { useWatch } from '@/lib/hooks';
import type { Papel } from '@/lib/types';

import { cores, type NomeIcone } from './ui';

interface Item {
  rota: Href & string;
  titulo: string;
  icone: NomeIcone;
  iconeAtivo: NomeIcone;
  /** Outras telas que pertencem a esta seção (prefixos de rota). */
  secoes: string[];
}

const ITENS: Record<Papel, Item[]> = {
  tutor: [
    { rota: '/tutor', titulo: 'Início', icone: 'home-outline', iconeAtivo: 'home', secoes: ['/solicitar', '/petshop', '/prestador-perfil', '/avaliacoes'] },
    { rota: '/tutor/servicos', titulo: 'Serviços', icone: 'paw-outline', iconeAtivo: 'paw', secoes: ['/pedido'] },
    { rota: '/conversas', titulo: 'Conversas', icone: 'chatbubbles-outline', iconeAtivo: 'chatbubbles', secoes: ['/chat'] },
    { rota: '/tutor/pets', titulo: 'Meus Pets', icone: 'heart-outline', iconeAtivo: 'heart', secoes: ['/pet'] },
    { rota: '/tutor/perfil', titulo: 'Perfil', icone: 'person-outline', iconeAtivo: 'person', secoes: ['/meus-dados', '/admin', '/favoritos'] },
  ],
  prestador: [
    { rota: '/prestador', titulo: 'Pedidos', icone: 'file-tray-outline', iconeAtivo: 'file-tray', secoes: ['/pedido'] },
    { rota: '/conversas', titulo: 'Conversas', icone: 'chatbubbles-outline', iconeAtivo: 'chatbubbles', secoes: ['/chat'] },
    { rota: '/prestador/agenda', titulo: 'Agenda', icone: 'calendar-outline', iconeAtivo: 'calendar', secoes: [] },
    { rota: '/prestador/historico', titulo: 'Histórico', icone: 'time-outline', iconeAtivo: 'time', secoes: ['/avaliacoes'] },
    { rota: '/prestador/perfil', titulo: 'Perfil', icone: 'person-outline', iconeAtivo: 'person', secoes: ['/meus-dados', '/documentos', '/prestador-perfil', '/admin'] },
  ],
  petshop: [
    { rota: '/loja', titulo: 'Início', icone: 'home-outline', iconeAtivo: 'home', secoes: [] },
    { rota: '/loja-agenda', titulo: 'Agenda', icone: 'calendar-outline', iconeAtivo: 'calendar', secoes: ['/loja-pedido', '/agendamento-loja'] },
    { rota: '/loja-dados', titulo: 'Minha loja', icone: 'storefront-outline', iconeAtivo: 'storefront', secoes: ['/petshop'] },
    { rota: '/loja-conta', titulo: 'Conta', icone: 'person-outline', iconeAtivo: 'person', secoes: ['/notificacoes', '/suporte', '/configuracoes', '/termos', '/ajuda'] },
  ],
};

/** Telas sem menu: entrada, login e cadastro inicial. */
const SEM_MENU = ['/', '/login', '/cadastro', '/papel'];

export function useMostrarMenu() {
  const { user, perfil, loading } = useAuth();
  const caminho = usePathname();
  return !loading && !!user && !!perfil?.papel && !!perfil.onboarded && !SEM_MENU.includes(caminho);
}

function ativo(item: Item, caminho: string, itens: Item[]) {
  if (caminho === item.rota) return true;
  // Abas: rota exata ganha; senão, a seção pelo prefixo.
  if (itens.some((i) => i.rota === caminho)) return false;
  return item.secoes.some((s) => caminho === s || caminho.startsWith(`${s}/`));
}

/** Menu inferior fixo em todas as telas de quem já entrou (substitui a barra das abas). */
export function MenuInferior() {
  const { user, perfil } = useAuth();
  const caminho = usePathname();
  const baixo = useSafeAreaInsets().bottom;
  const conversas = useWatch(watchConversas, user ? [user.uid] : null);
  const naoLidas = user ? (conversas ?? []).filter((c) => naoLida(c, user.uid)).length : 0;
  // Pet shop: bolinha na Agenda com os agendamentos que chegaram desde a última visita.
  const ehLoja = perfil?.papel === 'petshop';
  const pedidosLoja = useWatch(watchPedidosLoja, ehLoja && user ? [user.uid] : null);
  const levados = useWatch(watchAgendamentosLoja, ehLoja && user ? [user.uid] : null);
  const vistaEm = useAgendaVistaEm(ehLoja ? user?.uid : undefined);
  const novosLoja =
    (pedidosLoja ?? []).filter((p) => !statusFinais.includes(p.status) && ehNovo(p.tempos.aguardando, vistaEm)).length +
    (levados ?? []).filter((a) => agendamentoAtivo(a) && ehNovo(a.criadoEm, vistaEm)).length;
  if (!perfil?.papel) return null;
  const itens = ITENS[perfil.papel];
  const contador = (rota: string) => (rota === '/conversas' ? naoLidas : rota === '/loja-agenda' ? novosLoja : 0);

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: cores.borda,
        paddingBottom: Math.max(baixo, 6),
        paddingTop: 6,
      }}>
      {itens.map((item) => {
        const sel = ativo(item, caminho, itens);
        const cor = sel ? (ehLoja ? cores.azul : cores.primaria) : cores.textoSuave;
        const n = contador(item.rota);
        return (
          <Pressable
            key={item.rota}
            onPress={() => router.navigate(item.rota)}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={item.titulo}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}>
            <View>
              <Ionicons name={sel ? item.iconeAtivo : item.icone} size={24} color={cor} />
              {n > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -10,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    backgroundColor: cores.perigo,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: '#fff',
                  }}>
                  <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{n > 9 ? '9+' : n}</Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: 11, fontWeight: sel ? '700' : '500', color: cor }}>{item.titulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
