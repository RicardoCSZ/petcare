import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { ESPECIE, PORTE } from '@/components/agendamento-loja';
import { ContatoTutor } from '@/components/contato-tutor';
import { Expansivel } from '@/components/expansivel';
import { FotosLoja } from '@/components/fotos-loja';
import { Botao, Carregando, Cartao, Link, Selo, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { FotoPet } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { PROXIMA_ETAPA_LOJA, mudarAgendamento, servicosDoAgendamento, statusAgendamentoLabel, watchAgendamento } from '@/lib/agendamentos';
import { watchPetShops } from '@/lib/api';
import { brl, dataHora, emojiServico, hora, nomeServico } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { abrirNoMapa } from '@/lib/mapas';
import { confirm, notify } from '@/lib/notify';
import type { StatusAgendamento } from '@/lib/types';

const ETAPAS: { status: StatusAgendamento; titulo: string }[] = [
  { status: 'agendado', titulo: 'Agendado' },
  { status: 'no_petshop', titulo: 'Pet chegou na loja' },
  { status: 'servico_iniciado', titulo: 'Serviço iniciado' },
  { status: 'pronto_retorno', titulo: 'Pronto para buscar' },
  { status: 'concluido', titulo: 'Pet entregue ao tutor' },
];

/** Agendamento em que o tutor leva o pet ao pet shop: visão do tutor (cancelar, como chegar) e da loja (etapas). */
export default function DetalheAgendamentoLoja() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, loading } = useAuth();
  const ag = useWatch(watchAgendamento, [id]);
  const lojas = useWatch(watchPetShops, []);
  const [ocupado, setOcupado] = useState(false);

  if (!loading && !user) return <Redirect href="/login" />;
  if (ag === undefined || !user) return <Carregando />;
  if (!ag) return <Tela><Texto>Agendamento não encontrado.</Texto></Tela>;

  const a = ag;
  const souLoja = user.uid === a.petShopDonoId;
  const loja = lojas?.find((l) => l.id === a.petShopId);
  const pet = a.pet;
  const proxima = souLoja ? PROXIMA_ETAPA_LOJA[a.status] : undefined;
  const cancelavel = a.status === 'agendado';
  const cancelado = a.status === 'cancelado';

  async function mudar(para: StatusAgendamento, pergunta?: string) {
    if (pergunta && !(await confirm('Confirmar', pergunta))) return;
    setOcupado(true);
    try {
      await mudarAgendamento(a, para, souLoja ? 'loja' : 'tutor');
    } catch {
      notify('Erro', 'Não foi possível atualizar. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  const detalhes = [ESPECIE[pet.especie], pet.raca, pet.porte ? PORTE[pet.porte] : null, pet.pesoKg ? `${pet.pesoKg} kg` : null].filter(Boolean).join(' · ');

  return (
    <Tela
      rodape={
        proxima || cancelavel ? (
          <>
            {proxima && <Botao titulo={proxima.titulo} carregando={ocupado} onPress={() => mudar(proxima.para)} />}
            {cancelavel && (
              <Botao
                titulo="Cancelar agendamento"
                variante="perigoContorno"
                onPress={() => mudar('cancelado', souLoja ? `Cancelar o agendamento de ${pet.nome}?` : `Cancelar o agendamento de ${pet.nome} no ${a.petShopNome}?`)}
              />
            )}
          </>
        ) : undefined
      }>
      <Cartao style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <FotoPet foto={pet.foto} especie={pet.especie} tamanho={64} />
          <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
            {detalhes ? <Text style={{ fontSize: 13, color: cores.textoSuave }}>{detalhes}</Text> : null}
            <Selo
              texto={statusAgendamentoLabel[a.status]}
              cor={cancelado ? cores.perigo : a.status === 'concluido' ? cores.sucesso : cores.primaria}
              fundo={cancelado ? cores.perigoClaro : cores.primariaClara}
            />
          </View>
        </View>
        <Linha icone="calendar-outline" texto={`${souLoja ? 'Chegada prevista' : 'Leve o pet'}: ${dataHora(a.agendadoPara)}`} forte />
        <Linha icone="walk-outline" texto={souLoja ? `O tutor ${a.tutorNome.split(' ')[0]} traz e busca o pet` : 'Você leva e busca o pet'} />
        {souLoja && a.status !== 'concluido' && a.status !== 'cancelado' && <ContatoTutor agendamentoId={a.id} tutorNome={a.tutorNome} petNome={pet.nome} />}
      </Cartao>

      {!souLoja && (
        <Cartao style={{ gap: 6 }}>
          <Subtitulo>{a.petShopNome}</Subtitulo>
          {loja?.endereco ? <Linha icone="location-outline" texto={loja.endereco} /> : null}
          {loja?.horario ? <Linha icone="time-outline" texto={loja.horario} /> : null}
          {loja?.endereco ? (
            <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
              <Link onPress={() => abrirNoMapa(`${a.petShopNome} ${loja.endereco}`)}>Como chegar</Link>
            </View>
          ) : null}
        </Cartao>
      )}

      {/* Serviços e (para a loja) ficha do pet num cartão só, cada um abre ao tocar. */}
      <Cartao style={{ paddingVertical: 2 }}>
        <Expansivel
          primeiro
          icone="cut-outline"
          titulo="Serviços"
          inicialAberto={!souLoja}
          resumo={`${servicosDoAgendamento(a).map((s) => nomeServico(s, a.nomesServicos)).join(', ')} · ${brl(a.valorPetShop)}`}>
          {servicosDoAgendamento(a).map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16 }}>{emojiServico(s)}</Text>
              <Text style={{ flex: 1, color: cores.texto, fontSize: 15 }}>{nomeServico(s, a.nomesServicos)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 8 }}>
            <Text style={{ color: cores.textoSuave }}>{souLoja ? 'A cobrar na loja' : 'Pago na loja'}</Text>
            <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 16 }}>{brl(a.valorPetShop)}</Text>
          </View>
        </Expansivel>
        {souLoja && (
          <Expansivel
            icone="paw-outline"
            titulo="Ficha do pet"
            destaque={pet.necessidadesEspeciais?.trim() || pet.observacoes?.trim() ? 'cuidados' : undefined}
            resumo={[pet.temperamento, pet.vacinas?.length ? `${pet.vacinas.length} vacina(s)` : null].filter(Boolean).join(' · ') || 'Temperamento, vacinas e cuidados'}>
            {pet.necessidadesEspeciais?.trim() || pet.observacoes?.trim() ? (
              <View style={{ flexDirection: 'row', gap: 8, backgroundColor: cores.avisoClaro, borderRadius: 12, padding: 10 }}>
                <Ionicons name="alert-circle-outline" size={18} color={cores.aviso} />
                <Text style={{ flex: 1, color: cores.texto, lineHeight: 19 }}>{[pet.necessidadesEspeciais, pet.observacoes].filter((x) => x?.trim()).join(' · ')}</Text>
              </View>
            ) : null}
            <Linha icone="happy-outline" texto={`Temperamento: ${pet.temperamento || 'não informado'}`} />
            <Linha icone="medkit-outline" texto={`Vacinas: ${pet.vacinas?.length ? pet.vacinas.join(', ') : 'nenhuma informada'}`} />
          </Expansivel>
        )}
      </Cartao>

      {a.observacoes ? (
        <Cartao style={{ backgroundColor: cores.avisoClaro, borderColor: cores.avisoClaro }}>
          <Texto negrito>Recado do tutor</Texto>
          <Texto>{a.observacoes}</Texto>
        </Cartao>
      ) : null}

      {!cancelado && (
        <FotosLoja
          alvo={{ colecao: 'agendamentosLoja', id: a.id, tutorId: a.tutorId, petNome: pet.nome, lojaNome: a.petShopNome }}
          uid={user.uid}
          souLoja={souLoja}
          status={a.status}
          tutorNome={a.tutorNome}
        />
      )}

      <Cartao style={{ gap: 8 }}>
        <Subtitulo>Andamento</Subtitulo>
        {cancelado ? (
          <Texto cor={cores.perigo}>
            Cancelado {a.canceladoPor === 'loja' ? 'pela loja' : 'pelo tutor'} às {hora(a.tempos.cancelado)}
          </Texto>
        ) : (
          ETAPAS.map((e) => {
            const t = a.tempos[e.status];
            return (
              <View key={e.status} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name={t ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={t ? cores.sucesso : cores.borda} />
                <Text style={{ flex: 1, color: t ? cores.texto : cores.textoSuave }}>{e.titulo}</Text>
                <Text style={{ color: cores.textoSuave, fontSize: 13 }}>{t ? hora(t) : ''}</Text>
              </View>
            );
          })
        )}
      </Cartao>
      {!souLoja && cancelavel && (
        <Texto suave centro tamanho={12}>
          Dá para cancelar até o pet chegar na loja.
        </Texto>
      )}
    </Tela>
  );
}

function Linha({ icone, texto, forte }: { icone: keyof typeof Ionicons.glyphMap; texto: string; forte?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={icone} size={16} color={cores.textoSuave} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: cores.texto, lineHeight: 20, fontWeight: forte ? '700' : '400' }}>{texto}</Text>
    </View>
  );
}
