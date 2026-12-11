import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { watchPedidosTutor } from '@/lib/api';
import { COMISSAO_PRESTADOR, GORJETAS, TAXA_TUTOR, calcularValores, pct } from '@/lib/comissao';
import { brl, dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';
import { pacoteParaPedido, saldo, usarPacote, watchMeusPacotes } from '@/lib/pacotes';
import {
  STATUS_PAGAMENTO,
  centavosDe,
  ehPrimeiroPedido,
  enviarComprovante,
  erroFuncao,
  gerarPix,
  informarGorjeta,
  informarPagamento,
  pixParaPetrilha,
  txidGorjeta,
  pagamentoExigido,
  watchConfigPagamentos,
  watchPagador,
  watchPagamento,
  watchRecebedor,
} from '@/lib/pagamentos';
import { txidDoPedido } from '@/lib/pix';
import type { Pedido } from '@/lib/types';
import { cpfValido, formatarCpf } from '@/lib/verificacao';

import { QrCode } from './qr-code';
import { Botao, Campo, Cartao, Erro, Subtitulo, Texto, cores } from './ui';

/** Linha "rótulo ......... valor". */
function Linha({ rotulo, valor, forte, cor }: { rotulo: string; valor: string; forte?: boolean; cor?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: forte ? cores.texto : cores.textoSuave, fontWeight: forte ? '800' : '400', flex: 1 }}>{rotulo}</Text>
      <Text style={{ color: cor ?? cores.texto, fontWeight: forte ? '800' : '600' }}>{valor}</Text>
    </View>
  );
}

/**
 * Valores e pagamento do pedido (config/pagamentos). O tutor vê preço + taxa e paga por Pix depois do
 * aceite; o prestador vê preço − comissão e se já foi pago. Pagamento desligado: não aparece.
 */
export function PagamentoPedido({ pedido, souPrestador, souTutor }: { pedido: Pedido; souPrestador: boolean; souTutor: boolean }) {
  const { user } = useAuth();
  const cfg = useWatch(watchConfigPagamentos, []);
  const ativos = pagamentoExigido(cfg, pedido);
  const pagamento = useWatch(watchPagamento, ativos ? [pedido.id] : null);
  const recebedor = useWatch(watchRecebedor, ativos && souPrestador ? [pedido.prestadorId] : null);
  const cpfSalvo = useWatch(watchPagador, ativos && cfg?.modo === 'pagarme' && souTutor && user ? [user.uid] : null);
  // Promoção de primeiro pedido (config.primeiroSemTaxa): precisa dos outros pedidos do tutor.
  const doTutor = useWatch(watchPedidosTutor, ativos && cfg?.primeiroSemTaxa && souTutor ? [pedido.tutorId] : null);
  // Pacote de passeios com saldo para este prestador e duração.
  const meusPacotes = useWatch(watchMeusPacotes, ativos && cfg?.modo === 'manual' && souTutor && pedido.tipo === 'passeio' ? [pedido.tutorId] : null);
  const [comprovante, setComprovante] = useState<string | null>(null);
  const [gorjeta, setGorjeta] = useState<number | null>(null);
  const [cpf, setCpf] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (cpfSalvo && !cpf) setCpf(formatarCpf(cpfSalvo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpfSalvo]);

  if (!cfg || !ativos || (!souPrestador && !souTutor)) return null;

  const manual = cfg.modo === 'manual';
  // Já avisado: vale o que foi registrado; senão, promoção se for o primeiro pedido.
  const semTaxa = pagamento ? pagamento.cupom === 'primeiro_pedido' : manual && !!cfg.primeiroSemTaxa && !!doTutor && ehPrimeiroPedido(pedido, doTutor);
  const v = calcularValores(pedido.valor, { semTaxa });
  const status = pagamento?.status;
  const encerrado = ['cancelado', 'recusado', 'expirado'].includes(pedido.status);
  const expirou = !manual && status === 'pendente' && !!pagamento?.expiraEm && pagamento.expiraEm.toMillis() < Date.now();
  const aguardaPix = souTutor && !encerrado && pedido.status === 'aceito' && pedido.pagamento !== 'pago';
  // Pix manual: centavos de identificação deixam o valor único no extrato (já gravados, se avisado).
  const centavos = manual && !pagamento?.pacoteId ? (pagamento?.centavos ?? centavosDe(pedido.id, 'pedido')) : 0;
  const total = v.totalTutor + centavos;
  const codigo = manual ? pixParaPetrilha(cfg, total, txidDoPedido(pedido.id)) : pagamento?.pixCopiaECola;
  // Gorjeta: pedido pago pelo app e concluído, ainda sem gorjeta (ou recusada).
  const podeGorjeta =
    manual && souTutor && pedido.status === 'concluido' && status === 'pago' && (!pagamento?.gorjetaStatus || pagamento.gorjetaStatus === 'recusada');
  const centavosGorjeta = centavosDe(pedido.id, 'gorjeta');
  const codigoGorjeta = podeGorjeta && gorjeta ? pixParaPetrilha(cfg, gorjeta + centavosGorjeta, txidGorjeta(pedido.id)) : null;

  // Manual: mostra o Pix até o tutor avisar (ou de novo se o admin não achou).
  const mostraPixManual = manual && aguardaPix && (!status || status === 'recusado');
  const pacote = mostraPixManual && !status && meusPacotes ? pacoteParaPedido(pedido, meusPacotes) : null;
  const pagoComPacote = !!pagamento?.pacoteId;
  // Pagar.me: gera cobrança quando não há uma vigente.
  const podeGerar = !manual && aguardaPix && (!status || status === 'falhou' || status === 'expirado' || expirou);

  async function copiar(texto?: string | null) {
    if (!texto) return;
    await Clipboard.setStringAsync(texto);
    notify('Código copiado', 'Cole no app do seu banco, em Pix › Pix Copia e Cola.');
  }

  async function pagarComPacote() {
    if (!pacote) return;
    if (!(await confirm('Usar pacote', `Pagar este passeio com 1 crédito do pacote? Restam ${saldo(pacote)}.`, 'Usar pacote'))) return;
    setOcupado(true);
    try {
      await usarPacote(pedido, pacote);
    } catch {
      notify('Erro', 'Não foi possível usar o pacote. Confira se ele ainda está válido.');
    } finally {
      setOcupado(false);
    }
  }

  async function anexar() {
    const origem = await perguntarOrigem('Comprovante do Pix');
    if (!origem) return;
    const img = await escolherImagem(origem, { largura: 1000, qualidade: 0.6 });
    if (!img) return;
    if (img.length > 600_000) return notify('Imagem grande', 'Recorte só a parte do comprovante e tente de novo.');
    setComprovante(img);
  }

  async function jaPaguei() {
    if (!(await confirm('Já pagou?', `Confirme que você enviou o Pix de ${brl(total)}. Vamos conferir no extrato e avisar você e o prestador.`, 'Já paguei'))) return;
    setOcupado(true);
    try {
      if (comprovante) await enviarComprovante(pedido.id, pedido.tutorId, comprovante).catch(() => {});
      await informarPagamento(pedido, pagamento ?? null, cfg!, { semTaxa });
    } catch {
      notify('Erro', 'Não foi possível registrar o aviso. Tente novamente.');
    } finally {
      setOcupado(false);
    }
  }

  async function enviarGorjeta() {
    if (!gorjeta) return;
    if (!(await confirm('Gorjeta', `Confirme que você enviou o Pix de ${brl(gorjeta + centavosGorjeta)}. ${brl(gorjeta)} vão para o prestador.`, 'Já enviei'))) return;
    setOcupado(true);
    try {
      await informarGorjeta(pedido, gorjeta, cfg!);
      setGorjeta(null);
      notify('Obrigado!', 'Assim que conferirmos, a gorjeta vai para o prestador.');
    } catch {
      notify('Erro', 'Não foi possível registrar a gorjeta.');
    } finally {
      setOcupado(false);
    }
  }

  async function gerar() {
    setErro('');
    if (!cpfValido(cpf)) return setErro('CPF inválido.');
    setOcupado(true);
    try {
      await gerarPix(pedido.id, cpf);
    } catch (e) {
      setErro(erroFuncao(e, 'Não foi possível gerar o Pix. Tente novamente.'));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Subtitulo>Pagamento</Subtitulo>
        {status && !expirou ? <Text style={{ color: STATUS_PAGAMENTO[status].cor, fontWeight: '700' }}>{STATUS_PAGAMENTO[status].rotulo}</Text> : null}
      </View>

      {pagoComPacote ? (
        <Linha rotulo={souTutor ? 'Pago com o pacote de passeios' : 'Pago com pacote · você recebe'} valor={souTutor ? '1 crédito' : brl(pagamento!.repasse)} forte />
      ) : souTutor ? (
        <>
          <Linha rotulo="Serviço" valor={brl(v.valor)} />
          <Linha
            rotulo={semTaxa ? 'Taxa de serviço Petrilha' : `Taxa de serviço Petrilha (${pct(TAXA_TUTOR)})`}
            valor={semTaxa ? 'Grátis no 1º pedido 🎉' : brl(v.taxaTutor)}
            cor={semTaxa ? cores.sucesso : undefined}
          />
          {centavos > 0 && <Linha rotulo="Centavos de identificação do Pix" valor={brl(centavos)} />}
          <Linha rotulo="Total" valor={brl(total)} forte />
        </>
      ) : (
        <>
          <Linha rotulo="Valor do serviço" valor={brl(v.valor)} />
          <Linha rotulo={`Comissão Petrilha (${pct(COMISSAO_PRESTADOR)})`} valor={`− ${brl(v.comissao)}`} />
          <Linha rotulo="Você recebe" valor={brl(v.repasse)} forte cor={cores.sucesso} />
        </>
      )}

      {souTutor && pedido.status === 'aguardando' && (
        <Texto suave tamanho={13}>
          Você paga por Pix pelo app depois que o prestador aceitar. O serviço começa só depois do pagamento confirmado.
        </Texto>
      )}

      {/* ----- Pacote de passeios ----- */}
      {pacote && (
        <View style={{ gap: 6, backgroundColor: '#EAF7F1', borderRadius: 12, padding: 12 }}>
          <Text style={{ color: cores.sucesso, fontWeight: '800' }}>
            Você tem {saldo(pacote)} passeio{saldo(pacote) === 1 ? '' : 's'} no pacote com {pedido.prestadorNome.split(' ')[0]}
          </Text>
          <Botao titulo="Usar pacote (sem pagar agora)" carregando={ocupado} onPress={pagarComPacote} />
          <Texto suave tamanho={12}>Ou pague este passeio avulso pelo Pix abaixo.</Texto>
        </View>
      )}

      {/* ----- Pix manual (chave do Petrilha) ----- */}
      {mostraPixManual && codigo && (
        <View style={{ gap: 10, alignItems: 'center' }}>
          {status === 'recusado' && (
            <Text style={{ color: cores.perigo, alignSelf: 'stretch' }}>
              Não encontramos o seu Pix{pagamento?.motivo ? `: ${pagamento.motivo}` : '.'} Confira e avise de novo.
            </Text>
          )}
          <QrCode valor={codigo} />
          <Texto suave tamanho={13} centro>
            Pague {brl(total)} para {cfg.nomeRecebedor ?? 'Petrilha'} lendo o QR Code ou com o Pix Copia e Cola. O valor já vem preenchido; pague
            exatamente esse valor, com os centavos, para confirmarmos mais rápido.
          </Texto>
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            <Botao titulo="Copiar código Pix" variante="secundario" icone={<Ionicons name="copy-outline" size={18} color={cores.primaria} />} onPress={() => copiar(codigo)} />
            {comprovante ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Image source={{ uri: comprovante }} style={{ width: 48, height: 64, borderRadius: 6 }} />
                <Text style={{ flex: 1, color: cores.sucesso }}>Comprovante anexado</Text>
                <Text onPress={() => setComprovante(null)} style={{ color: cores.perigo, fontWeight: '700' }}>
                  Remover
                </Text>
              </View>
            ) : (
              <Botao titulo="Anexar comprovante (opcional)" variante="claro" icone={<Ionicons name="attach-outline" size={18} color={cores.texto} />} onPress={anexar} />
            )}
            <Botao titulo="Já paguei" icone={<Ionicons name="checkmark-circle-outline" size={18} color="#fff" />} carregando={ocupado} onPress={jaPaguei} />
          </View>
        </View>
      )}
      {mostraPixManual && !codigo && <Texto suave tamanho={13}>Pagamento indisponível no momento. Fale com o suporte.</Texto>}
      {manual && souTutor && status === 'informado' && pedido.pagamento !== 'pago' && (
        <Texto suave tamanho={13}>
          Recebemos seu aviso. Estamos conferindo o Pix e avisamos você e o prestador assim que confirmar.
        </Texto>
      )}

      {/* ----- Pagar.me ----- */}
      {podeGerar && (
        <View style={{ gap: 8 }}>
          {(status === 'expirado' || expirou) && <Texto suave tamanho={13}>O Pix anterior expirou. Gere um novo.</Texto>}
          {status === 'falhou' && <Text style={{ color: cores.perigo }}>O pagamento não foi aprovado. Gere um novo Pix.</Text>}
          <Campo rotulo="CPF do pagador" value={cpf} onChangeText={(t) => setCpf(formatarCpf(t))} keyboardType="number-pad" placeholder="000.000.000-00" />
          <Erro>{erro}</Erro>
          <Botao titulo={`Pagar ${brl(v.totalTutor)} com Pix`} icone={<Ionicons name="qr-code-outline" size={18} color="#fff" />} carregando={ocupado} onPress={gerar} />
        </View>
      )}
      {!manual && souTutor && status === 'pendente' && !expirou && codigo && (
        <View style={{ gap: 10, alignItems: 'center' }}>
          {pagamento?.pixQrUrl ? <Image source={{ uri: pagamento.pixQrUrl }} style={{ width: 220, height: 220 }} accessibilityLabel="QR Code do Pix" /> : <QrCode valor={codigo} />}
          <Texto suave tamanho={13} centro>
            Escaneie o QR Code ou copie o código no app do seu banco.
            {pagamento?.expiraEm ? ` Vale até ${dataHora(pagamento.expiraEm)}.` : ''}
          </Texto>
          <View style={{ alignSelf: 'stretch' }}>
            <Botao titulo="Copiar código Pix" variante="secundario" icone={<Ionicons name="copy-outline" size={18} color={cores.primaria} />} onPress={() => copiar(codigo)} />
          </View>
        </View>
      )}

      {/* ----- Prestador ----- */}
      {souPrestador && manual && !recebedor?.chavePix && recebedor !== undefined && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: cores.aviso }}>Cadastre sua chave Pix para receber os repasses.</Text>
          <Botao titulo="Cadastrar chave Pix" variante="secundario" onPress={() => router.push('/recebimento')} />
        </View>
      )}
      {souPrestador && pedido.status === 'aceito' && pedido.pagamento !== 'pago' && (
        <Texto suave tamanho={13}>
          {status === 'informado' ? 'O tutor avisou que pagou; estamos conferindo.' : 'Aguardando o tutor pagar.'} Endereço e telefone do tutor aparecem
          depois do pagamento confirmado, e só então você pode sair para o serviço.
        </Texto>
      )}
      {souPrestador && pedido.pagamento === 'pago' && (
        <Texto suave tamanho={13}>
          {pagamento?.repassadoEm
            ? `Repasse de ${brl(pagamento.repasse ?? v.repasse)} enviado em ${dataHora(pagamento.repassadoEm)}.`
            : manual
              ? `Pago pelo tutor. Você recebe ${brl(pagamento?.repasse ?? v.repasse)} por Pix na sua chave depois de concluir o serviço.`
              : 'Pago pelo tutor. O valor cai na sua conta cadastrada em Recebimentos, conforme o prazo do Pagar.me.'}
        </Texto>
      )}
      {/* ----- Gorjeta ----- */}
      {podeGorjeta && (
        <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 10 }}>
          <Texto negrito>Gostou do serviço? Deixe uma gorjeta</Texto>
          <Texto suave tamanho={13}>
            Vai 100% para {pedido.prestadorNome.split(' ')[0]}.{pagamento?.gorjetaStatus === 'recusada' ? ' Não encontramos a anterior; envie de novo.' : ''}
          </Texto>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {GORJETAS.map((g) => (
              <View key={g} style={{ flex: 1 }}>
                <Botao titulo={brl(g)} variante={gorjeta === g ? 'primario' : 'secundario'} onPress={() => setGorjeta(gorjeta === g ? null : g)} />
              </View>
            ))}
          </View>
          {codigoGorjeta && gorjeta && (
            <View style={{ gap: 8, alignItems: 'center' }}>
              <QrCode valor={codigoGorjeta} tamanho={180} />
              <View style={{ alignSelf: 'stretch', gap: 8 }}>
                <Botao titulo="Copiar código Pix" variante="secundario" onPress={() => copiar(codigoGorjeta)} />
                <Botao titulo={`Já enviei ${brl(gorjeta + centavosGorjeta)}`} carregando={ocupado} onPress={enviarGorjeta} />
              </View>
            </View>
          )}
        </View>
      )}
      {souTutor && pagamento?.gorjetaStatus && pagamento.gorjetaStatus !== 'recusada' && pagamento.gorjeta ? (
        <Texto suave tamanho={13}>
          Gorjeta de {brl(pagamento.gorjeta)} {pagamento.gorjetaRepassadaEm ? 'entregue ao prestador. Obrigado! 💛' : 'em conferência.'}
        </Texto>
      ) : null}
      {souPrestador && pagamento?.gorjetaRepassadaEm && pagamento.gorjeta ? (
        <Text style={{ color: cores.sucesso, fontWeight: '700' }}>Você ganhou {brl(pagamento.gorjeta)} de gorjeta 🎉</Text>
      ) : null}

      {(status === 'estornando' || status === 'estornado') && (
        <Texto suave tamanho={13}>
          Pedido encerrado sem o serviço: o valor pago {status === 'estornado' ? 'foi devolvido' : 'está sendo devolvido'} ao tutor pelo Pix.
        </Texto>
      )}
      {souTutor && encerrado && pedido.pagamento === 'pago' && status === 'pago' && (
        <Texto suave tamanho={13}>O pedido não vai acontecer: vamos devolver o seu Pix em breve.</Texto>
      )}
    </Cartao>
  );
}
