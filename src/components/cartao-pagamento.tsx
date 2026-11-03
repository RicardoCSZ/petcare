import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { brl, dividirValor } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { STATUS_PAGAMENTO, mensagemErro, pagarComPix, watchPagamento, watchPagamentosAtivos, watchTemCpf } from '@/lib/pagamentos';
import type { Pedido } from '@/lib/types';
import { cpfValido, formatarCpf } from '@/lib/verificacao';

import { Botao, Campo, Erro, Texto, cores, raio } from './ui';

/**
 * Pagamento do pedido (com pagamentos ligados). Tutor: paga por Pix depois do aceite.
 * Prestador: vê se já pode começar e quanto recebe. Some com os pagamentos desligados.
 */
export function CartaoPagamento({ pedido, souPrestador }: { pedido: Pedido; souPrestador: boolean }) {
  const { user } = useAuth();
  const ativos = useWatch(watchPagamentosAtivos, []);
  const pag = useWatch(watchPagamento, [pedido.id]);
  const temCpf = useWatch(watchTemCpf, user && !souPrestador ? [user.uid] : null);
  const [cpf, setCpf] = useState('');
  const [erro, setErro] = useState('');
  const [gerando, setGerando] = useState(false);
  const [agora] = useState(() => Date.now());

  const relevante = pedido.status === 'aceito' || !!pedido.pagamento;
  if (!ativos || pag === undefined || !relevante) return null;

  const pago = pag?.status === 'pago';
  const pixValido = pag?.status === 'pendente' && !!pag.pixCodigo && (pag.expiraEm?.toMillis() ?? 0) > agora;
  const { prestador: repasse } = dividirValor(pedido.valor);

  async function gerarPix() {
    setErro('');
    if (!temCpf && !cpfValido(cpf)) return setErro('Informe um CPF válido.');
    setGerando(true);
    try {
      await pagarComPix(pedido.id, temCpf ? undefined : cpf);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setGerando(false);
    }
  }

  async function copiar() {
    if (!pag?.pixCodigo) return;
    await Clipboard.setStringAsync(pag.pixCodigo);
    notify('Código copiado', 'Cole no app do seu banco, em Pix Copia e Cola.');
  }

  const cabecalho = (icone: keyof typeof Ionicons.glyphMap, cor: string, titulo: string, sub: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${cor}1F`, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={20} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: cores.texto }}>{titulo}</Text>
        <Text style={{ fontSize: 13, color: cores.textoSuave }}>{sub}</Text>
      </View>
    </View>
  );

  const caixa = { backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: pago ? cores.sucesso : cores.borda, padding: 14, gap: 12 } as const;

  // ----- Prestador -----
  if (souPrestador) {
    return (
      <View style={caixa}>
        {pago
          ? cabecalho('checkmark-circle', cores.sucesso, 'Pedido pago', `Você recebe ${brl(repasse)} na sua conta.`)
          : pag && pag.status !== 'pendente'
            ? cabecalho('wallet-outline', cores.textoSuave, STATUS_PAGAMENTO[pag.status], `Valor do pedido: ${brl(pedido.valor)}`)
            : cabecalho('time-outline', cores.aviso, 'Aguardando pagamento do tutor', 'Você inicia o serviço depois que o pagamento for confirmado.')}
      </View>
    );
  }

  // ----- Tutor -----
  if (pago) return <View style={caixa}>{cabecalho('checkmark-circle', cores.sucesso, 'Pago com Pix', `${brl(pedido.valor)} · confirmado`)}</View>;
  if (pag && ['estornando', 'estornado', 'cancelado'].includes(pag.status)) {
    return <View style={caixa}>{cabecalho('return-down-back', cores.azul, STATUS_PAGAMENTO[pag.status], brl(pedido.valor))}</View>;
  }
  if (pedido.status !== 'aceito') return null;

  return (
    <View style={[caixa, { borderColor: cores.primaria, borderWidth: 2 }]}>
      {cabecalho('qr-code-outline', cores.primaria, `Pagar ${brl(pedido.valor)} com Pix`, 'O serviço começa depois do pagamento. Se cancelar no prazo, o valor volta.')}

      {pixValido ? (
        <>
          {pag?.pixImagem ? (
            <Image source={{ uri: pag.pixImagem }} style={{ width: 200, height: 200, alignSelf: 'center' }} accessibilityLabel="QR Code do Pix" />
          ) : null}
          <Pressable
            onPress={copiar}
            accessibilityRole="button"
            style={{ backgroundColor: cores.fundo, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, color: cores.textoSuave, fontSize: 12 }} numberOfLines={2}>
              {pag?.pixCodigo}
            </Text>
            <Ionicons name="copy-outline" size={18} color={cores.primaria} />
          </Pressable>
          <Botao titulo="Copiar código Pix" icone={<Ionicons name="copy-outline" size={18} color="#fff" />} onPress={copiar} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="time-outline" size={14} color={cores.textoSuave} />
            <Texto suave tamanho={12}>
              Vale até {pag?.expiraEm?.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. A confirmação chega aqui sozinha.
            </Texto>
          </View>
        </>
      ) : (
        <>
          {pag?.status === 'falhou' ? <Texto tamanho={13}>O último Pix não foi concluído. Gere outro.</Texto> : null}
          {temCpf === false && (
            <Campo rotulo="CPF de quem paga" value={cpf} onChangeText={(v) => setCpf(formatarCpf(v))} keyboardType="number-pad" placeholder="000.000.000-00" />
          )}
          <Erro>{erro}</Erro>
          <Botao titulo={pag?.status === 'pendente' ? 'Gerar novo Pix' : 'Gerar Pix'} carregando={gerando} onPress={gerarPix} />
          <Pressable onPress={() => router.push('/termos')} hitSlop={6}>
            <Text style={{ color: cores.textoSuave, fontSize: 12, textAlign: 'center' }}>Pagamento processado pelo Pagar.me · ver regras de cancelamento</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
