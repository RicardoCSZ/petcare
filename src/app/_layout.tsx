import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CabecalhoTela } from '@/components/cabecalho-tela';
import { ProvedorMenu } from '@/components/contexto-menu';
import { GerenciadorPush } from '@/components/gerenciador-push';
import { DialogosWeb } from '@/components/dialogos-web';
import { MenuInferior, useMostrarMenu } from '@/components/menu-inferior';
import { MarcadorOnline } from '@/components/online';
import { PortaTermos } from '@/components/termos';
import { TravaBiometria } from '@/components/trava-biometria';
import { cores } from '@/components/ui';
import { AuthProvider } from '@/context/AuthContext';
import { comMonitoramento, iniciarMonitoramento } from '@/lib/monitoramento';

// UI pensada para celular: no navegador, coluna centralizada com largura de celular.
const WEB_MAX_WIDTH = 520;

iniciarMonitoramento();

export default comMonitoramento(RootLayout);

function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <GerenciadorPush />
        <MarcadorOnline />
        <View style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? '#EFE4D8' : cores.fundo }}>
          <View
            style={
              Platform.OS === 'web'
                ? { flex: 1, width: '100%', maxWidth: WEB_MAX_WIDTH, alignSelf: 'center', backgroundColor: cores.fundo }
                : { flex: 1 }
            }>
            <TravaBiometria>
              <PortaTermos>
                <Navegacao />
              </PortaTermos>
            </TravaBiometria>
          </View>
        </View>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Pilha de telas + menu inferior fixo (para quem já entrou). */
function Navegacao() {
  const mostrarMenu = useMostrarMenu();
  return (
    <ProvedorMenu visivel={mostrarMenu}>
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            // Cabeçalho verde em todas as telas (components/cabecalho-tela.tsx).
            header: ({ navigation, options, back }) => (
              <CabecalhoTela
                titulo={typeof options.title === 'string' ? options.title : ''}
                tituloCustom={typeof options.headerTitle === 'function' ? (options.headerTitle as never) : undefined}
                direita={options.headerRight as never}
                onVoltar={back && options.headerBackVisible !== false ? navigation.goBack : undefined}
              />
            ),
            contentStyle: { backgroundColor: cores.fundo },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="cadastro" options={{ title: 'Criar conta' }} />
          <Stack.Screen name="papel" options={{ headerShown: false }} />
          <Stack.Screen name="meus-dados" options={{ title: 'Meus dados' }} />
          <Stack.Screen name="tutor" options={{ headerShown: false }} />
          <Stack.Screen name="prestador" options={{ headerShown: false }} />
          <Stack.Screen name="pet/novo" options={{ title: 'Cadastrar Pet' }} />
          <Stack.Screen name="pet/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="solicitar/passeio" options={{ title: 'Solicitar Passeio' }} />
          <Stack.Screen name="solicitar/petshop" options={{ title: 'Levar ao Pet Shop' }} />
          <Stack.Screen name="solicitar/petsitter" options={{ title: 'Hospedagem' }} />
          <Stack.Screen name="solicitar/prestador" options={{ title: 'Escolher prestador' }} />
          <Stack.Screen name="pedido/[id]" options={{ title: 'Acompanhar serviço' }} />
          <Stack.Screen name="prestador-perfil/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="avaliacoes/[id]" options={{ title: 'Avaliações' }} />
          <Stack.Screen name="petshop/[id]" options={{ title: 'Pet Shop' }} />
          <Stack.Screen name="documentos" options={{ title: 'Verificação do prestador' }} />
          <Stack.Screen name="admin" options={{ title: 'Analisar documentos' }} />
          <Stack.Screen name="conversas" options={{ title: 'Conversas' }} />
          <Stack.Screen name="favoritos" options={{ title: 'Meus favoritos' }} />
          <Stack.Screen name="familia" options={{ title: 'Família' }} />
          <Stack.Screen name="indicacao" options={{ title: 'Indique e ganhe' }} />
          <Stack.Screen name="desempenho" options={{ title: 'Meu desempenho' }} />
          <Stack.Screen name="respostas-rapidas" options={{ title: 'Respostas rápidas' }} />
          <Stack.Screen name="meus-problemas" options={{ title: 'Meus relatos' }} />
          <Stack.Screen name="acessos-pet" options={{ title: 'Quem viu a ficha' }} />
          <Stack.Screen name="boas-vindas" options={{ headerShown: false }} />
          <Stack.Screen name="recebimento" options={{ title: 'Recebimentos' }} />
          <Stack.Screen name="admin-pagamentos" options={{ title: 'Pagamentos' }} />
          <Stack.Screen name="admin-painel" options={{ title: 'Painel' }} />
          <Stack.Screen name="pacotes" options={{ title: 'Meus pacotes' }} />
          <Stack.Screen name="saude-pet/[id]" options={{ title: 'Saúde do pet' }} />
          <Stack.Screen name="historico-pet/[id]" options={{ title: 'Histórico do pet' }} />
          <Stack.Screen name="relatorio-pet/[id]" options={{ title: 'Relatório do mês' }} />
          <Stack.Screen name="chat/[id]" options={{ title: '' }} />
          <Stack.Screen name="termos" options={{ title: 'Termos e privacidade' }} />
          <Stack.Screen name="excluir-conta" options={{ title: 'Excluir conta' }} />
          <Stack.Screen name="problema/[id]" options={{ title: 'Relatar problema' }} />
          <Stack.Screen name="diario/[id]" options={{ title: 'Diário de cuidados' }} />
          <Stack.Screen name="notificacoes" options={{ title: 'Notificações' }} />
          <Stack.Screen name="suporte/index" options={{ title: 'Fale com a gente' }} />
          <Stack.Screen name="suporte/[id]" options={{ title: 'Chamado' }} />
          <Stack.Screen name="admin-suporte" options={{ title: 'Fila do suporte' }} />
          {/* Abas do pet shop (menu inferior): sem voltar nem animação entre elas. */}
          <Stack.Screen name="loja" options={{ title: 'Início', headerBackVisible: false, animation: 'none', gestureEnabled: false }} />
          <Stack.Screen name="loja-agenda" options={{ title: 'Agenda', headerBackVisible: false, animation: 'none', gestureEnabled: false }} />
          <Stack.Screen name="loja-dados" options={{ title: 'Minha loja', headerBackVisible: false, animation: 'none', gestureEnabled: false }} />
          <Stack.Screen name="loja-conta" options={{ title: 'Conta', headerBackVisible: false, animation: 'none', gestureEnabled: false }} />
          <Stack.Screen name="loja-pedido/[id]" options={{ title: 'Agendamento' }} />
          <Stack.Screen name="agendamento-loja/[id]" options={{ title: 'Agendamento no pet shop' }} />
          <Stack.Screen name="admin-lojas" options={{ title: 'Lojas para aprovar' }} />
          <Stack.Screen name="admin-problemas" options={{ title: 'Problemas relatados' }} />
          <Stack.Screen name="ajuda" options={{ title: 'Central de ajuda' }} />
          <Stack.Screen name="configuracoes" options={{ title: 'Configurações' }} />
        </Stack>
      </View>
      {mostrarMenu && <MenuInferior />}
      <DialogosWeb />
    </ProvedorMenu>
  );
}
