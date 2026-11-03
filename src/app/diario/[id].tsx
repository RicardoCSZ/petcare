import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Botao, Carregando, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedido } from '@/lib/api';
import {
  MAX_NOTA,
  STATUS_DIARIO,
  TIPOS_LIVRES,
  diaDaHospedagem,
  marcarTarefa,
  pedeTexto,
  registrar,
  rotinaPorDia,
  rotuloDia,
  situacaoRotina,
  tipoRegistro,
  watchDiario,
  type RegistroDiario,
  type TipoRegistro,
} from '@/lib/diario';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';

const hora = (r: RegistroDiario) => r.criadoEm?.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ?? '…';

const PLACEHOLDER: Partial<Record<TipoRegistro, string>> = {
  alimentacao: 'Quanto comeu? Ex.: comeu toda a ração',
  agua: 'Ex.: troquei e completei a tigela',
  necessidades: 'Ex.: xixi e cocô normais no tapete',
  brincadeira: 'Ex.: 15 min de bolinha',
  remedio: 'Qual remédio e dose? Ex.: 1/2 comprimido do vermífugo',
  humor: 'Ex.: tranquilo, veio pedir carinho',
  ocorrencia: 'O que aconteceu? Ex.: vomitou depois de comer',
  observacao: 'Escreva a observação',
};

/** Diário de cuidados (pet sitter): o cuidador marca a rotina e registra a visita; o tutor acompanha ao vivo. */
export default function Diario() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const pedido = useWatch(watchPedido, [id]);
  const registros = useWatch(watchDiario, [id]);
  const [tipo, setTipo] = useState<Exclude<TipoRegistro, 'tarefa'> | null>(null);
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [marcando, setMarcando] = useState<number | null>(null);
  const [pulando, setPulando] = useState<{ i: number; motivo: string } | null>(null);
  const [agora] = useState(() => Date.now());
  /** Hospedagem: dia escolhido nas abas (null = hoje). */
  const [diaEscolhido, setDiaEscolhido] = useState<number | null>(null);

  if (pedido === undefined || !registros || !user) return <Carregando />;
  if (!pedido) {
    return (
      <Tela>
        <Texto>Pedido não encontrado.</Texto>
      </Tela>
    );
  }

  const souPrestador = user.uid === pedido.prestadorId;
  const podeRegistrar = souPrestador && STATUS_DIARIO.includes(pedido.status);
  const porDia = rotinaPorDia(pedido);
  // Até hoje (ou o último dia, depois de concluída): dias futuros ainda não se marcam.
  const hoje = porDia ? (pedido.status === 'concluido' ? (pedido.diarias ?? 1) - 1 : diaDaHospedagem(pedido, agora)) : 0;
  const dia = porDia ? Math.min(diaEscolhido ?? hoje, hoje) : null;
  const { itens, feitos, total } = situacaoRotina(pedido, registros, dia);
  const livres = registros.filter((r) => r.tipo !== 'tarefa');
  const primeiroNome = (souPrestador ? pedido.tutorNome : pedido.prestadorNome).split(' ')[0];

  async function marcar(i: number, status: 'feito' | 'nao_feito', motivo = '') {
    if (status === 'nao_feito' && !motivo.trim()) return notify('Informe o motivo', `${primeiroNome} verá o motivo.`);
    setMarcando(i);
    try {
      await marcarTarefa(pedido!, i, status, motivo, dia);
      setPulando(null);
    } catch {
      notify('Erro', 'Não foi possível registrar.');
    } finally {
      setMarcando(null);
    }
  }

  async function salvar() {
    if (!tipo) return;
    if (pedeTexto(tipo) && !nota.trim()) return notify(tipo === 'ocorrencia' ? 'Descreva a ocorrência.' : 'Escreva a observação.');
    if (tipo === 'ocorrencia' && !(await confirm('Ocorrência', `${primeiroNome} recebe um aviso na hora. Registrar?`, 'Registrar'))) return;
    setSalvando(true);
    try {
      await registrar(pedido!, tipo, nota);
      setTipo(null);
      setNota('');
    } catch {
      notify('Erro', 'Não foi possível registrar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <Texto suave>
        {souPrestador
          ? `Marque a rotina ${porDia ? 'de cada dia' : ''} e registre o que fizer. ${primeiroNome} acompanha em tempo real.`
          : `O que ${primeiroNome} fez com ${pedido.pet.nome}, em tempo real.`}
      </Texto>

      {/* Hospedagem: um checklist por dia, como o prontuário */}
      {porDia && total > 0 && hoje > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
          {Array.from({ length: hoje + 1 }, (_, d) => {
            const ativo = d === dia;
            const r = situacaoRotina(pedido, registros, d);
            const completo = r.feitos === r.total;
            return (
              <Pressable
                key={d}
                onPress={() => setDiaEscolhido(d)}
                accessibilityRole="tab"
                accessibilityState={{ selected: ativo }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 12,
                  borderWidth: 1.5,
                  borderColor: ativo ? cores.roxo : cores.borda,
                  backgroundColor: ativo ? cores.roxoClaro : '#fff',
                  alignItems: 'center',
                }}>
                <Text style={{ fontWeight: '700', fontSize: 13, color: ativo ? cores.roxo : cores.texto }}>{rotuloDia(pedido, d)}</Text>
                <Text style={{ fontSize: 11, color: completo ? cores.sucesso : cores.textoSuave }}>
                  {completo ? '✓ completo' : `${r.feitos}/${r.total}`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Checklist da rotina */}
      {total > 0 && (
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, padding: 14, gap: 12, borderWidth: 1, borderColor: cores.borda }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="list-outline" size={18} color={cores.roxo} />
            <Text style={{ flex: 1, fontWeight: '800', color: cores.texto }}>
              {porDia && dia != null ? `Rotina · ${dia === hoje && pedido.status !== 'concluido' ? 'hoje' : rotuloDia(pedido, dia).toLowerCase()}` : 'Rotina da visita'}
            </Text>
            <Text style={{ fontWeight: '800', color: feitos === total ? cores.sucesso : cores.textoSuave }}>
              {feitos}/{total}
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: cores.borda, overflow: 'hidden' }}>
            <View style={{ width: `${(feitos / total) * 100}%`, height: 6, backgroundColor: cores.sucesso }} />
          </View>
          {itens.map(({ i, tarefa, registro }) => {
            const feito = registro?.status === 'feito';
            const naoFeito = registro?.status === 'nao_feito';
            const aberto = podeRegistrar && !registro;
            return (
              <View key={i} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons
                    name={feito ? 'checkmark-circle' : naoFeito ? 'close-circle' : 'ellipse-outline'}
                    size={24}
                    color={feito ? cores.sucesso : naoFeito ? cores.perigo : cores.textoSuave}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: cores.texto, fontWeight: '600', textDecorationLine: feito ? 'line-through' : 'none' }}>{tarefa}</Text>
                    <Text style={{ fontSize: 12, color: feito ? cores.sucesso : naoFeito ? cores.perigo : cores.textoSuave }}>
                      {feito ? `Feito às ${hora(registro)}` : naoFeito ? `Não feito às ${hora(registro)}${registro.nota ? ` · ${registro.nota}` : ''}` : 'Pendente'}
                    </Text>
                  </View>
                  {aberto && pulando?.i !== i && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable
                        onPress={() => setPulando({ i, motivo: '' })}
                        style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: cores.borda }}>
                        <Text style={{ color: cores.textoSuave, fontWeight: '700', fontSize: 13 }}>Não fiz</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => marcar(i, 'feito')}
                        disabled={marcando === i}
                        style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: cores.sucesso, opacity: marcando === i ? 0.6 : 1 }}>
                        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>Feito</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
                {aberto && pulando?.i === i && (
                  <View style={{ gap: 6, paddingLeft: 34 }}>
                    <TextInput
                      value={pulando.motivo}
                      onChangeText={(motivo) => setPulando({ i, motivo })}
                      placeholder="Motivo (ex.: não achei a ração)"
                      placeholderTextColor={cores.textoSuave}
                      maxLength={120}
                      style={{ borderWidth: 1, borderColor: cores.borda, borderRadius: 10, padding: 10, color: cores.texto }}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Botao titulo="Voltar" variante="claro" onPress={() => setPulando(null)} />
                      </View>
                      <View style={{ flex: 2 }}>
                        <Botao titulo="Registrar não feito" variante="perigo" carregando={marcando === i} onPress={() => marcar(i, 'nao_feito', pulando.motivo)} />
                      </View>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
          {podeRegistrar && <Texto suave tamanho={12}>{primeiroNome} vê cada item e recebe um aviso se algum não for feito.</Texto>}
        </View>
      )}

      {/* Novo registro */}
      {podeRegistrar ? (
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, padding: 14, gap: 12, borderWidth: 1, borderColor: cores.borda }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Novo registro</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TIPOS_LIVRES.map((t) => {
              const ativo = t.tipo === tipo;
              return (
                <Pressable
                  key={t.tipo}
                  onPress={() => setTipo(ativo ? null : (t.tipo as Exclude<TipoRegistro, 'tarefa'>))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    borderWidth: 1.5,
                    borderColor: ativo ? t.cor : cores.borda,
                    backgroundColor: ativo ? `${t.cor}18` : '#fff',
                  }}>
                  <Ionicons name={t.icone} size={15} color={t.cor} />
                  <Text style={{ fontSize: 13, color: cores.texto, fontWeight: ativo ? '700' : '500' }}>{t.rotulo}</Text>
                </Pressable>
              );
            })}
          </View>
          {tipo ? (
            <>
              <TextInput
                value={nota}
                onChangeText={setNota}
                multiline
                maxLength={MAX_NOTA}
                placeholder={(PLACEHOLDER[tipo] ?? 'Detalhes') + (pedeTexto(tipo) ? '' : ' (opcional)')}
                placeholderTextColor={cores.textoSuave}
                style={{ borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 12, minHeight: 70, textAlignVertical: 'top', color: cores.texto }}
              />
              {tipo === 'ocorrencia' && <Text style={{ fontSize: 12, color: cores.perigo }}>{primeiroNome} recebe uma notificação na hora.</Text>}
              <Botao titulo="Registrar" carregando={salvando} onPress={salvar} />
            </>
          ) : (
            <Texto suave tamanho={12}>
              Escolha o tipo de registro.
            </Texto>
          )}
        </View>
      ) : souPrestador && pedido.status !== 'concluido' ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Ionicons name="time-outline" size={16} color={cores.textoSuave} />
          <View style={{ flex: 1 }}>
            <Texto suave tamanho={13}>
              Você registra depois de iniciar o atendimento.
            </Texto>
          </View>
        </View>
      ) : null}

      {/* Linha do tempo */}
      {livres.length > 0 ? (
        <View style={{ gap: 0 }}>
          <Text style={{ fontWeight: '800', color: cores.texto, marginBottom: 10 }}>Linha do tempo</Text>
          {livres.map((r, i) => {
            const t = tipoRegistro(r.tipo);
            return (
              <View key={r.id} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ alignItems: 'center', width: 30 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: `${t.cor}1F`, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={t.icone} size={16} color={t.cor} />
                  </View>
                  {i < livres.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: cores.borda }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: 16 }}>
                  <Text style={{ color: cores.texto, fontWeight: '700' }}>
                    {t.rotulo} <Text style={{ color: cores.textoSuave, fontWeight: '400' }}>· {hora(r)}</Text>
                  </Text>
                  {r.nota ? <Text style={{ color: r.tipo === 'ocorrencia' ? cores.perigo : cores.texto, marginTop: 2, lineHeight: 20 }}>{r.nota}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        total === 0 && (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
            <Ionicons name="document-text-outline" size={40} color={cores.textoSuave} />
            <Texto suave centro>
              {souPrestador ? 'Os registros aparecem aqui e para o tutor.' : 'Os registros do cuidador aparecem aqui durante a visita.'}
            </Texto>
          </View>
        )
      )}
    </Tela>
  );
}
