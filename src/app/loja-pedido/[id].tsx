import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Expansivel } from '@/components/expansivel';
import { FotoVeiculo } from '@/components/foto-veiculo';
import { FotosLoja } from '@/components/fotos-loja';
import { ACAO_LOJA, ESPECIE, ETAPAS_LOJA, PORTE, seloLoja } from '@/components/agendamento-loja';
import { Avatar, Botao, Carregando, Cartao, Selo, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { FotoPet } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { mudarStatus, watchPedido, watchPetShops, watchPerfil } from '@/lib/api';
import { brl, dataHora, emojiServico, hora, nomeServico, servicosDoPedido, statusDesfeitos, statusLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { formatarPlaca } from '@/lib/verificacao';

/** Pet shop: detalhes de um agendamento (ficha do pet, serviços, motorista e etapas), com as ações da loja. */
export default function DetalheAgendamentoLoja() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, loading } = useAuth();
  const pedido = useWatch(watchPedido, [id]);
  const motorista = useWatch(watchPerfil, pedido ? [pedido.prestadorId] : null);
  const lojas = useWatch(watchPetShops, pedido?.petShopId ? [] : null);
  const [ocupado, setOcupado] = useState(false);

  if (!loading && !user) return <Redirect href="/login" />;
  if (pedido === undefined || !user) return <Carregando />;
  if (!pedido || pedido.petShopDonoId !== user.uid) return <Tela><Texto>Agendamento não encontrado.</Texto></Tela>;

  const p = pedido;
  const pet = p.pet;
  const selo = seloLoja(p);
  const acao = ACAO_LOJA[p.status];
  const precos = lojas?.find((l) => l.id === p.petShopId)?.servicos;
  const desfeito = statusDesfeitos.includes(p.status);

  async function avancar() {
    if (!acao) return;
    setOcupado(true);
    try {
      await mudarStatus(p, acao.para);
    } catch {
      notify('Erro', 'Não foi possível atualizar. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  const detalhes = [ESPECIE[pet.especie], pet.raca, PORTE[pet.porte], pet.pesoKg ? `${pet.pesoKg} kg` : null].filter(Boolean).join(' · ');

  return (
    <Tela rodape={acao ? <Botao titulo={acao.titulo} carregando={ocupado} onPress={avancar} icone={<Ionicons name={acao.icone} size={18} color="#fff" />} /> : undefined}>
      {/* Pet e situação */}
      <Cartao style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <FotoPet foto={pet.foto} especie={pet.especie} tamanho={72} />
          <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: cores.texto }}>{pet.nome}</Text>
            <Text style={{ fontSize: 13, color: cores.textoSuave }}>{detalhes}</Text>
            <Selo texto={selo.texto} cor={selo.cor} fundo={selo.fundo} />
          </View>
        </View>
        <Linha icone="calendar-outline" texto={`Chegada prevista: ${dataHora(p.agendadoPara)}`} forte />
        <Linha icone="person-outline" texto={`Tutor: ${p.tutorNome.split(' ')[0]}`} />
      </Cartao>

      {/* Serviços e ficha do pet num cartão só, cada um abre ao tocar. */}
      <Cartao style={{ paddingVertical: 2 }}>
        <Expansivel
          primeiro
          icone="cut-outline"
          titulo="Serviços"
          resumo={`${servicosDoPedido(p).map((s) => nomeServico(s, p.nomesServicos)).join(', ')}${p.valorPetShop != null ? ` · ${brl(p.valorPetShop)}` : ''}`}>
          {servicosDoPedido(p).map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16 }}>{emojiServico(s)}</Text>
              <Text style={{ flex: 1, color: cores.texto, fontSize: 15 }}>{nomeServico(s, p.nomesServicos)}</Text>
              {precos?.[s] != null && <Text style={{ color: cores.textoSuave }}>{brl(precos[s]!)}</Text>}
            </View>
          ))}
          {p.valorPetShop != null && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: cores.borda, paddingTop: 8 }}>
              <Text style={{ color: cores.textoSuave }}>A cobrar na loja</Text>
              <Text style={{ fontWeight: '800', color: cores.texto, fontSize: 16 }}>{brl(p.valorPetShop)}</Text>
            </View>
          )}
        </Expansivel>
        <Expansivel
          icone="paw-outline"
          titulo="Ficha do pet"
          destaque={pet.necessidadesEspeciais?.trim() || pet.observacoes?.trim() ? 'cuidados' : undefined}
          resumo={[pet.temperamento, pet.vacinas.length ? `${pet.vacinas.length} vacina(s)` : null, pet.castrado ? 'castrado' : null].filter(Boolean).join(' · ') || 'Temperamento, vacinas e cuidados'}>
          {pet.necessidadesEspeciais?.trim() || pet.observacoes?.trim() ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: cores.avisoClaro, borderRadius: 12, padding: 10 }}>
              <Ionicons name="alert-circle-outline" size={18} color={cores.aviso} />
              <Text style={{ flex: 1, color: cores.texto, lineHeight: 19 }}>{[pet.necessidadesEspeciais, pet.observacoes].filter((x) => x?.trim()).join(' · ')}</Text>
            </View>
          ) : null}
          <Linha icone="happy-outline" texto={`Temperamento: ${pet.temperamento || 'não informado'}`} />
          <Linha icone="medkit-outline" texto={`Vacinas: ${pet.vacinas.length ? pet.vacinas.join(', ') : 'nenhuma informada'}`} />
          <Linha icone="cut-outline" texto={pet.castrado ? 'Castrado' : 'Não castrado'} />
        </Expansivel>
      </Cartao>
      {p.observacoes ? (
        <Cartao style={{ backgroundColor: cores.avisoClaro, borderColor: cores.avisoClaro }}>
          <Texto negrito>Recado do tutor</Texto>
          <Texto>{p.observacoes}</Texto>
        </Cartao>
      ) : null}

      {/* Motorista */}
      <Cartao style={{ gap: 10 }}>
        <Subtitulo>Motorista</Subtitulo>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar foto={motorista?.foto} nome={p.prestadorNome} tamanho={48} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: cores.texto, fontSize: 15 }}>{p.prestadorNome}</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }}>Leva e traz o pet</Text>
          </View>
        </View>
        {motorista?.fotoVeiculo ? <FotoVeiculo foto={motorista.fotoVeiculo} /> : null}
        {p.veiculo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.azulClaro, borderRadius: 12, padding: 10 }}>
            <Ionicons name="car-sport" size={20} color={cores.azul} />
            <Text style={{ flex: 1, color: cores.texto }}>
              {p.veiculo.modelo} {p.veiculo.cor}
            </Text>
            <View style={{ backgroundColor: '#fff', borderRadius: 6, borderWidth: 1.5, borderColor: cores.texto, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ fontWeight: '800', letterSpacing: 1, color: cores.texto }}>{formatarPlaca(p.veiculo.placa)}</Text>
            </View>
          </View>
        ) : (
          <Texto suave tamanho={13}>
            O carro aparece aqui quando o motorista confirmar.
          </Texto>
        )}
      </Cartao>

      {!desfeito && (
        <FotosLoja
          alvo={{ colecao: 'pedidos', id: p.id, tutorId: p.tutorId, petNome: pet.nome, lojaNome: p.petShopNome ?? 'O pet shop' }}
          uid={user.uid}
          souLoja
          status={p.status}
          tutorNome={p.tutorNome}
        />
      )}

      {/* Etapas */}
      <Cartao style={{ gap: 8 }}>
        <Subtitulo>Andamento</Subtitulo>
        {desfeito ? (
          <Texto cor={cores.perigo}>
            {statusLabel(p.status, p.tipo)} às {hora(p.tempos[p.status])}
          </Texto>
        ) : (
          ETAPAS_LOJA.map((e) => {
            const t = p.tempos[e.status];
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
      {p.status === 'pronto_retorno' && <Texto suave centro tamanho={13}>O motorista foi avisado para buscar o pet.</Texto>}
    </Tela>
  );
}

function Linha({ icone, texto, forte }: { icone: keyof typeof Ionicons.glyphMap; texto: string; forte?: boolean }): ReactNode {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={icone} size={16} color={cores.textoSuave} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: cores.texto, lineHeight: 20, fontWeight: forte ? '700' : '400' }}>{texto}</Text>
    </View>
  );
}
