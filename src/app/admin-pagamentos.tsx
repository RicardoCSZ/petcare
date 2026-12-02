import * as Clipboard from 'expo-clipboard';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Linha, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedido } from '@/lib/api';
import { brl, dataHora, statusLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import {
  confirmarGorjeta,
  confirmarPagamento,
  getComprovante,
  marcarEstorno,
  marcarRepasse,
  marcarRepasseGorjeta,
  recusarPagamento,
  watchConfigPagamentos,
  watchGorjetasPorStatus,
  watchPagamentosPorStatus,
  watchRecebedor,
  type Pagamento,
} from '@/lib/pagamentos';
import { confirmarPacote, devolverCredito, recusarPacote, watchPacote, watchPacotesPorStatus, type Pacote } from '@/lib/pacotes';
import { TIPOS_CHAVE } from '@/lib/pix';

type ComId = Pagamento & { id: string };
const DESFEITOS = ['cancelado', 'recusado', 'expirado'];

/**
 * Admin — Pix manual: confirmar os Pix que os tutores avisaram (conferindo valor e identificador no
 * extrato), repassar ao prestador depois do serviço concluído e devolver ao tutor quando o pedido
 * pago não acontece.
 */
export default function AdminPagamentos() {
  const { isAdmin, loading } = useAuth();
  const cfg = useWatch(watchConfigPagamentos, isAdmin ? [] : null);
  const informados = useWatch(watchPagamentosPorStatus, isAdmin ? ['informado'] : null);
  const pagos = useWatch(watchPagamentosPorStatus, isAdmin ? ['pago'] : null);
  const gorjetasInformadas = useWatch(watchGorjetasPorStatus, isAdmin ? ['informada'] : null) ?? [];
  const pacotesInformados = useWatch(watchPacotesPorStatus, isAdmin ? ['informado'] : null) ?? [];
  const gorjetasARepassar = useWatch(watchGorjetasPorStatus, isAdmin ? ['confirmada'] : null) ?? [];

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!cfg || !informados || !pagos) return <Carregando />;

  const pendentesRepasse = pagos.filter((p) => !p.repassadoEm) as ComId[];

  return (
    <Tela>
      {!cfg.ativo && (
        <Cartao>
          <Texto negrito>Pagamento pelo app desligado</Texto>
          <Texto suave tamanho={13}>
            Para ligar, crie no Firestore config/pagamentos com ativo: true, modo: "manual", chavePix, nomeRecebedor e cidadeRecebedor.
          </Texto>
        </Cartao>
      )}
      {cfg.ativo && <Texto suave tamanho={13}>Recebendo na chave {cfg.chavePix ?? '(não configurada)'}.</Texto>}

      <Subtitulo>Confirmar Pix ({informados.length})</Subtitulo>
      <Texto suave tamanho={13}>
        Cada Pix tem centavos próprios: procure no extrato o valor exato (ex.: R$ 105,37). O identificador PC… ajuda quando o banco mostra.
      </Texto>
      {informados.length === 0 && <Texto suave>Nada para conferir. 🎉</Texto>}
      {(informados as ComId[]).map((p) => (
        <CartaoConfirmar key={p.id} p={p} />
      ))}

      <Subtitulo>Pacotes para conferir ({pacotesInformados.length})</Subtitulo>
      {pacotesInformados.length === 0 && <Texto suave>Nenhum pacote para conferir.</Texto>}
      {pacotesInformados.map((k) => (
        <CartaoPacote key={k.id} k={k} />
      ))}

      <Subtitulo>Repasses e devoluções ({pendentesRepasse.length})</Subtitulo>
      {pendentesRepasse.length === 0 && <Texto suave>Nenhum repasse pendente.</Texto>}
      {pendentesRepasse.map((p) => (
        <CartaoRepasse key={p.id} p={p} />
      ))}

      <Subtitulo>Gorjetas ({gorjetasInformadas.length + gorjetasARepassar.length})</Subtitulo>
      {gorjetasInformadas.length + gorjetasARepassar.length === 0 && <Texto suave>Nenhuma gorjeta pendente.</Texto>}
      {(gorjetasInformadas as ComId[]).map((p) => (
        <CartaoGorjeta key={p.id} p={p} />
      ))}
      {(gorjetasARepassar as ComId[]).map((p) => (
        <CartaoGorjeta key={p.id} p={p} />
      ))}
    </Tela>
  );
}

function Cabecalho({ p }: { p: ComId }) {
  return (
    <>
      <Linha>
        <Texto negrito>{p.descricao ?? 'Serviço'}</Texto>
        <Pressionavel onPress={() => router.push(`/pedido/${p.id}`)}>Abrir pedido</Pressionavel>
      </Linha>
      <Texto suave tamanho={13}>
        Tutor: {p.tutorNome ?? '—'} · Prestador: {p.prestadorNome ?? '—'}
      </Texto>
    </>
  );
}

function Pressionavel({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Text onPress={onPress} style={{ color: cores.primaria, fontWeight: '700' }}>
      {children}
    </Text>
  );
}

function CartaoConfirmar({ p }: { p: ComId }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function agir(fn: () => Promise<void>) {
    setOcupado(true);
    try {
      await fn();
    } catch {
      notify('Erro', 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao style={{ gap: 6 }}>
      <Cabecalho p={p} />
      <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>{brl(p.totalTutor)}</Text>
      <Texto tamanho={14}>Identificador: {p.txid}</Texto>
      {p.cupom === 'primeiro_pedido' && <Text style={{ color: cores.sucesso }}>1º pedido: sem taxa de serviço</Text>}
      <Texto suave tamanho={13}>Avisado {dataHora(p.informadoEm)}</Texto>
      <BotaoComprovante pedidoId={p.id} />
      <Campo rotulo="Motivo (se não achar)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: não encontrei Pix de R$ 105,00" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Botao
            titulo="Não achei"
            variante="perigoContorno"
            carregando={ocupado}
            onPress={() => agir(() => recusarPagamento(p, motivo || `Não encontramos um Pix de ${brl(p.totalTutor)} com o identificador ${p.txid}.`))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Botao
            titulo="Recebi"
            carregando={ocupado}
            onPress={async () => {
              if (await confirm('Confirmar recebimento', `Você encontrou ${brl(p.totalTutor)} no extrato? O serviço é liberado.`, 'Recebi')) {
                await agir(() => confirmarPagamento(p));
              }
            }}
          />
        </View>
      </View>
    </Cartao>
  );
}

function CartaoRepasse({ p }: { p: ComId }) {
  const pedido = useWatch(watchPedido, [p.id]);
  const recebedor = useWatch(watchRecebedor, [p.prestadorId]);
  const pacote = useWatch(watchPacote, p.pacoteId ? [p.pacoteId] : null);
  const [ocupado, setOcupado] = useState(false);
  if (pedido === undefined || recebedor === undefined) return null;

  const desfeito = !!pedido && DESFEITOS.includes(pedido.status);
  const concluido = pedido?.status === 'concluido';

  async function copiar(t?: string) {
    if (!t) return;
    await Clipboard.setStringAsync(t);
    notify('Copiado', t);
  }
  async function agir(pergunta: string, fn: () => Promise<void>) {
    if (!(await confirm('Confirmar', pergunta))) return;
    setOcupado(true);
    try {
      await fn();
    } catch {
      notify('Erro', 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao style={{ gap: 6 }}>
      <Cabecalho p={p} />
      <Texto suave tamanho={13}>
        Pedido: {pedido ? statusLabel(pedido.status, pedido.tipo) : 'não encontrado'} · pago {dataHora(p.confirmadoEm)}
      </Texto>
      {desfeito && p.pacoteId ? (
        <>
          <Text style={{ color: cores.perigo, fontWeight: '700' }}>Passeio pago com pacote não aconteceu</Text>
          <Botao
            titulo="Devolver o crédito ao pacote"
            variante="secundario"
            carregando={ocupado}
            desabilitado={!pacote}
            onPress={() => agir('Devolver 1 passeio ao pacote do tutor?', () => devolverCredito(p.id, pacote!))}
          />
        </>
      ) : desfeito ? (
        <>
          <Text style={{ color: cores.perigo, fontWeight: '700' }}>Devolver {brl(p.totalTutor)} ao tutor</Text>
          <Texto suave tamanho={13}>No app do banco, abra o Pix recebido (identificador {p.txid}) e use "Devolver".</Texto>
          <Botao titulo="Marquei como devolvido" variante="secundario" carregando={ocupado} onPress={() => agir('O Pix já foi devolvido ao tutor?', () => marcarEstorno(p))} />
        </>
      ) : (
        <>
          <Text style={{ color: cores.texto, fontWeight: '700' }}>
            Repassar {brl(p.repasse)} ao prestador <Text style={{ color: cores.textoSuave, fontWeight: '400' }}>(fica {brl(p.totalTutor - p.repasse)})</Text>
          </Text>
          {recebedor?.chavePix ? (
            <Text onPress={() => copiar(recebedor.chavePix)} style={{ color: cores.primaria }}>
              {TIPOS_CHAVE.find((t) => t.valor === recebedor.tipoChave)?.rotulo ?? 'Chave'}: {recebedor.chavePix} · {recebedor.titular} (toque para copiar)
            </Text>
          ) : (
            <Text style={{ color: cores.perigo }}>Prestador sem chave Pix cadastrada.</Text>
          )}
          {!concluido && <Texto suave tamanho={13}>Repasse liberado depois que o serviço for concluído.</Texto>}
          <Botao
            titulo="Marquei o repasse como feito"
            variante="secundario"
            desabilitado={!concluido || !recebedor?.chavePix}
            carregando={ocupado}
            onPress={() => agir(`Já enviou ${brl(p.repasse)} para ${recebedor?.titular ?? 'o prestador'}?`, () => marcarRepasse(p))}
          />
        </>
      )}
    </Cartao>
  );
}

/** Abre o comprovante que o tutor anexou (se houver). */
function BotaoComprovante({ pedidoId }: { pedidoId: string }) {
  const [img, setImg] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  async function abrir() {
    setBuscando(true);
    const i = await getComprovante(pedidoId);
    setBuscando(false);
    if (i) setImg(i);
    else notify('Comprovante', 'O tutor não anexou comprovante.');
  }
  return (
    <>
      <Text onPress={buscando ? undefined : abrir} style={{ color: cores.primaria, fontWeight: '700' }}>
        {buscando ? 'Abrindo…' : 'Ver comprovante'}
      </Text>
      <Modal visible={!!img} transparent animationType="fade" onRequestClose={() => setImg(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} onPress={() => setImg(null)}>
          {img && <Image source={{ uri: img }} style={{ width: '100%', height: '85%' }} resizeMode="contain" />}
          <Text style={{ color: '#fff', textAlign: 'center', marginTop: 12 }}>Toque para fechar</Text>
        </Pressable>
      </Modal>
    </>
  );
}

function CartaoGorjeta({ p }: { p: ComId }) {
  const recebedor = useWatch(watchRecebedor, [p.prestadorId]);
  const [ocupado, setOcupado] = useState(false);
  const valor = p.gorjeta ?? 0;
  async function agir(pergunta: string, fn: () => Promise<void>) {
    if (!(await confirm('Confirmar', pergunta))) return;
    setOcupado(true);
    try {
      await fn();
    } catch {
      notify('Erro', 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Cartao style={{ gap: 6 }}>
      <Cabecalho p={p} />
      <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>Gorjeta {brl(valor)}</Text>
      {p.gorjetaStatus === 'informada' ? (
        <>
          <Texto suave tamanho={13}>
            Procure no extrato o Pix de {brl(valor + (p.gorjetaCentavos ?? 0))} (avisado {dataHora(p.gorjetaEm)}).
          </Texto>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Botao titulo="Não achei" variante="perigoContorno" carregando={ocupado} onPress={() => agir('Marcar gorjeta como não encontrada?', () => confirmarGorjeta(p, false))} />
            </View>
            <View style={{ flex: 1 }}>
              <Botao titulo="Recebi" carregando={ocupado} onPress={() => agir(`Recebeu ${brl(valor)}?`, () => confirmarGorjeta(p, true))} />
            </View>
          </View>
        </>
      ) : (
        <>
          <Texto tamanho={14}>
            Repassar {brl(valor)} (100%) para {recebedor?.titular ?? p.prestadorNome}: {recebedor?.chavePix ?? 'sem chave Pix'}
          </Texto>
          <Botao
            titulo="Marquei o repasse da gorjeta"
            variante="secundario"
            desabilitado={!recebedor?.chavePix}
            carregando={ocupado}
            onPress={() => agir(`Já enviou ${brl(valor)} ao prestador?`, () => marcarRepasseGorjeta(p))}
          />
        </>
      )}
    </Cartao>
  );
}

function CartaoPacote({ k }: { k: Pacote }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function agir(pergunta: string, fn: () => Promise<void>) {
    if (!(await confirm('Confirmar', pergunta))) return;
    setOcupado(true);
    try {
      await fn();
    } catch {
      notify('Erro', 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Cartao style={{ gap: 6 }}>
      <Texto negrito>
        Pacote de {k.quantidade} passeios ({k.duracaoMin} min)
      </Texto>
      <Texto suave tamanho={13}>
        Tutor: {k.tutorNome} · Prestador: {k.prestadorNome}
      </Texto>
      <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>{brl(k.totalTutor)}</Text>
      <Texto tamanho={14}>Identificador: {k.txid}</Texto>
      <Texto suave tamanho={13}>
        Desconto {Math.round(k.desconto * 100)}% · repasse de {brl(Math.round(k.repasse / k.quantidade))} por passeio feito · avisado {dataHora(k.informadoEm)}
      </Texto>
      <Campo rotulo="Motivo (se não achar)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: não encontrei o Pix" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Botao titulo="Não achei" variante="perigoContorno" carregando={ocupado} onPress={() => agir('Marcar o Pix do pacote como não encontrado?', () => recusarPacote(k, motivo))} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao titulo="Recebi" carregando={ocupado} onPress={() => agir(`Recebeu ${brl(k.totalTutor)}? O pacote é liberado.`, () => confirmarPacote(k))} />
        </View>
      </View>
    </Cartao>
  );
}
