import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';

import { MESES } from '@/components/calendario';
import { Botao, Carregando, Cartao, Subtitulo, Tela, Texto, cores, raio } from '@/components/ui';
import { FotoPet } from '@/components/visual';
import { watchPedidosTutor, watchPerfil, watchPet } from '@/lib/api';
import { brl, textoDuracao } from '@/lib/format';
import { carregarHistorico, type EntradaHistorico } from '@/lib/historico';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { imprimirHtml } from '@/lib/print';
import { mesesDoHistorico, montarRelatorio, nomeMes, relatorioHtml, relatorioTexto, taxaRotina } from '@/lib/relatorio';

const diaHora = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

/** Relatório mensal do pet: resumo na tela e documento completo em PDF (tutor e co-tutores). */
export default function RelatorioPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pet = useWatch(watchPet, [id]);
  const pedidos = useWatch(watchPedidosTutor, pet ? [pet.donoId] : null);
  const dono = useWatch(watchPerfil, pet ? [pet.donoId] : null);
  const [entradas, setEntradas] = useState<EntradaHistorico[] | null>(null);
  const [agora] = useState(() => new Date());
  const [escolhido, setEscolhido] = useState<{ ano: number; mes: number }>(() => ({ ano: agora.getFullYear(), mes: agora.getMonth() }));
  const [gerando, setGerando] = useState(false);

  const chave = pedidos ? pedidos.map((p) => `${p.id}:${p.status}`).join(',') : null;
  useEffect(() => {
    if (!chave || !pedidos) return;
    let cancelado = false;
    carregarHistorico(id, pedidos).then((e) => !cancelado && setEntradas(e));
    return () => {
      cancelado = true;
    };
    // `chave` resume `pedidos`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, id]);

  if (pet === undefined || !entradas) return <Carregando />;
  if (!pet) return <Tela><Texto>Pet não encontrado.</Texto></Tela>;

  const meses = mesesDoHistorico(entradas, agora);
  const r = montarRelatorio(entradas, escolhido.ano, escolhido.mes);
  const taxa = taxaRotina(r);
  const vazio = r.servicos.length + r.rotina.feitas + r.rotina.naoFeitas + r.remedios.length + r.ocorrencias.length + r.outros.length === 0;

  async function compartilharTexto() {
    const texto = relatorioTexto(r, pet!);
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(texto);
      notify('Resumo copiado', 'Cole onde quiser enviar.');
    } else await Share.share({ message: texto }).catch(() => {});
  }

  async function gerarPdf() {
    setGerando(true);
    try {
      const ok = await imprimirHtml(relatorioHtml(r, pet!, dono?.nome ?? ''));
      if (!ok) {
        notify('PDF indisponível', 'Esta versão do app ainda não gera PDF. Vamos compartilhar o resumo em texto.');
        await compartilharTexto();
      }
    } finally {
      setGerando(false);
    }
  }

  return (
    <Tela>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <FotoPet foto={pet.foto} especie={pet.especie} tamanho={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
          <Texto suave tamanho={13}>
            Resumo do mês para a família e o veterinário.
          </Texto>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {meses.map((m) => {
          const ativo = m.ano === escolhido.ano && m.mes === escolhido.mes;
          return (
            <Pressable
              key={`${m.ano}-${m.mes}`}
              onPress={() => setEscolhido(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                borderWidth: 1.5,
                borderColor: ativo ? cores.primaria : cores.borda,
                backgroundColor: ativo ? cores.primariaClara : '#fff',
              }}>
              <Text style={{ fontWeight: '700', color: ativo ? cores.primaria : cores.texto }}>
                {MESES[m.mes].slice(0, 3)}/{String(m.ano).slice(2)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Subtitulo>{nomeMes(r)}</Subtitulo>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Numero valor={String(r.servicos.length)} rotulo="serviços" />
        <Numero valor={taxa == null ? '—' : `${taxa}%`} rotulo="da rotina feita" cor={taxa == null ? cores.texto : taxa >= 90 ? cores.sucesso : taxa >= 70 ? cores.aviso : cores.perigo} />
        <Numero valor={String(r.remedios.length)} rotulo="remédios" cor={cores.roxo} />
        <Numero valor={String(r.ocorrencias.length)} rotulo="ocorrências" cor={r.ocorrencias.length ? cores.perigo : cores.texto} />
      </View>

      {vazio ? (
        <Texto suave centro>
          Nenhum serviço ou registro de {pet.nome} neste mês.
        </Texto>
      ) : (
        <>
          <Cartao style={{ gap: 6 }}>
            <Subtitulo>Serviços</Subtitulo>
            <Texto tamanho={14}>
              {r.passeios.n} passeio(s){r.passeios.minutos ? ` · ${textoDuracao(r.passeios.minutos)}` : ''} · {r.diarias} diária(s) · {r.transportes} transporte(s)
            </Texto>
            {r.cuidadores.length > 0 && <Texto suave tamanho={13}>Com {r.cuidadores.join(', ')}</Texto>}
            {r.gasto > 0 && <Texto suave tamanho={13}>Total no mês: {brl(r.gasto)}</Texto>}
          </Cartao>

          <Cartao style={{ gap: 6 }}>
            <Subtitulo>Rotina e diário</Subtitulo>
            <Texto tamanho={14}>
              {r.rotina.feitas} item(ns) da rotina feito(s), {r.rotina.naoFeitas} não feito(s) · {r.refeicoes} refeição(ões) · {r.agua} troca(s) de água
            </Texto>
            {r.naoFeitas.map((e) => (
              <Item key={e.id} icone="close-circle" cor={cores.perigo} quando={e.em} texto={`${e.titulo ?? ''}${e.nota ? `: ${e.nota}` : ''}`} />
            ))}
          </Cartao>

          {r.ocorrencias.length > 0 && (
            <Cartao style={{ gap: 6 }}>
              <Subtitulo>Ocorrências</Subtitulo>
              {r.ocorrencias.map((e) => (
                <Item key={e.id} icone="warning" cor={cores.perigo} quando={e.em} texto={`${e.pedido.prestadorNome.split(' ')[0]}: ${e.nota}`} />
              ))}
            </Cartao>
          )}
        </>
      )}

      <Botao titulo="Gerar PDF completo" icone={<Ionicons name="document-text-outline" size={18} color="#fff" />} carregando={gerando} onPress={gerarPdf} />
      <Botao titulo={Platform.OS === 'web' ? 'Copiar resumo em texto' : 'Compartilhar resumo em texto'} variante="secundario" onPress={compartilharTexto} />
    </Tela>
  );
}

function Numero({ valor, rotulo, cor = cores.texto }: { valor: string; rotulo: string; cor?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: raio.m, borderWidth: 1, borderColor: cores.borda, padding: 10, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: cor }}>{valor}</Text>
      <Text style={{ fontSize: 11, color: cores.textoSuave, textAlign: 'center' }}>{rotulo}</Text>
    </View>
  );
}

function Item({ icone, cor, quando, texto }: { icone: 'close-circle' | 'warning'; cor: string; quando: Date; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingTop: 6, borderTopWidth: 1, borderTopColor: cores.borda }}>
      <Ionicons name={icone} size={16} color={cor} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: cores.texto, lineHeight: 19 }}>
        <Text style={{ color: cores.textoSuave }}>{diaHora(quando)} · </Text>
        {texto}
      </Text>
    </View>
  );
}
