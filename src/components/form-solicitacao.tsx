import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { lojaFechadaEm } from '@/lib/agenda';
import { lojaPausadaEm } from '@/lib/lojas';
import { watchPrestadores } from '@/lib/api';
import { brl, diariasDe, orcamento, servicoAceitaVariosPets, textoDiarias } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { definirRascunho } from '@/lib/rascunho';
import { SEMANAS_PADRAO, datasDaSerie } from '@/lib/serie';

import { SeletorRecorrencia, type Recorrencia } from './seletor-recorrencia';
import { lerModelo, proximoNoHorario } from '@/lib/repetir';
import type { Agenda, Entrega, PetShop, ServicoPetShop, TipoServico } from '@/lib/types';

import { CampoEndereco, SeletorDataHora, SeletorPet } from './seletores';
import { Botao, Campo, Carregando, Erro, Tela, Texto, cores } from './ui';

type Props = Parameters<typeof Formulario>[0];

/** O formulário inicializa o endereço a partir do cadastro: só monta depois que a conta carregou. */
export function FormSolicitacao(props: Props) {
  const { loading } = useAuth();
  if (loading) return <Carregando />;
  return <Formulario {...props} />;
}

/**
 * Formulário comum de passeio / pet sitter / pet shop (tela 6):
 * pet, data e hora, endereço, observações e estimativa de preço no rodapé.
 */
function Formulario({
  tipo,
  duracaoMin = null,
  topo,
  extra,
  petShop,
  rotina,
  entrega,
  botao = 'Continuar',
  recorrente = false,
}: {
  tipo: TipoServico;
  duracaoMin?: number | null;
  /** Conteúdo acima do formulário (ex.: apresentação do serviço). */
  topo?: ReactNode;
  /** Campos específicos do serviço (ex.: duração do passeio). */
  extra?: ReactNode;
  petShop?: { id: string; servicos: ServicoPetShop[]; preco: number; semana?: Agenda['semana']; horario?: string; pausadoAte?: PetShop['pausadoAte']; pausaMotivo?: string };
  /** Pet sitter: rotina da visita (checklist do diário). */
  rotina?: string[];
  /** Hospedagem: quem leva o pet. "tutor" dispensa o endereço do tutor. */
  entrega?: Entrega;
  botao?: string;
  /** Oferece "Repetir toda semana" (passeio). */
  recorrente?: boolean;
}) {
  const { contato } = useAuth();
  const [modelo] = useState(() => lerModelo(tipo));
  const [petId, setPetId] = useState<string | undefined>(modelo?.petId);
  const [outrosPetIds, setOutrosPetIds] = useState<string[]>([]);
  const [quando, setQuando] = useState<Date | null>(() => (modelo ? proximoNoHorario(modelo.hora) : null));
  const [endereco, setEndereco] = useState(contato?.endereco ?? '');
  const [observacoes, setObservacoes] = useState(modelo?.observacoes ?? '');
  const [repetir, setRepetir] = useState<Recorrencia>({ ativa: false, dias: [], semanas: SEMANAS_PADRAO });
  const [erro, setErro] = useState('');

  const prestadores = useWatch(watchPrestadores, [tipo]);
  const precos = (prestadores ?? []).map((p) => orcamento(p.precos, tipo, duracaoMin)?.valor).filter((v): v is number => v != null);
  const aPartir = precos.length ? Math.min(...precos) : null;

  const nSerie = recorrente && repetir.ativa && quando ? datasDaSerie(quando, [...repetir.dias, quando.getDay()], repetir.semanas).length : 1;

  function continuar() {
    setErro('');
    if (!petId) return setErro('Escolha o pet.');
    if (!quando) return setErro('Escolha data e horário.');
    // Pet shop fechado no horário: o pet chegaria com a loja fechada.
    const fechada = petShop ? (lojaPausadaEm(petShop, quando) ?? lojaFechadaEm(petShop.semana, quando)) : null;
    if (fechada) return setErro(`${fechada}${petShop?.horario ? ` Funcionamento: ${petShop.horario}.` : ''}`);
    if (entrega !== 'tutor' && !endereco.trim()) return setErro('Informe o endereço.');
    const datas = recorrente && repetir.ativa ? datasDaSerie(quando, [...repetir.dias, quando.getDay()], repetir.semanas) : undefined;
    definirRascunho({
      tipo,
      petId,
      outrosPetIds: outrosPetIds.length ? outrosPetIds : undefined,
      quando,
      datas: datas && datas.length > 1 ? datas : undefined,
      duracaoMin,
      endereco: endereco.trim(),
      observacoes: observacoes.trim(),
      petShopId: petShop?.id,
      servicoPetShop: petShop?.servicos[0],
      servicosExtras: petShop && petShop.servicos.length > 1 ? petShop.servicos.slice(1) : undefined,
      rotina: rotina?.length ? rotina : undefined,
      entrega,
      prestadorPreferido: modelo ? { id: modelo.prestadorId, nome: modelo.prestadorNome } : undefined,
    });
    router.push('/solicitar/prestador');
  }

  return (
    <Tela
      rodape={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontSize: 24, fontWeight: '800', color: cores.texto }}>
                {aPartir != null ? brl(aPartir + (petShop?.preco ?? 0)) : '—'}
              </Text>
              <Text style={{ color: cores.textoSuave, fontSize: 13 }}>
                {aPartir != null ? (precos.length > 1 ? 'A partir de · estimativa' : 'Estimativa do serviço') : 'Sem prestadores ainda'}
                {aPartir != null && nSerie > 1 ? ` · por passeio (${nSerie} = ${brl(aPartir * nSerie)})` : ''}
                {petShop ? ' (inclui pet shop)' : ''}
                {aPartir != null && tipo === 'petsitter' ? ` · ${textoDiarias(diariasDe(duracaoMin))}` : ''}
              </Text>
            </View>
          </View>
          <Erro>{erro}</Erro>
          <Botao titulo={botao} onPress={continuar} />
        </>
      }>
      {modelo && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.primariaClara, borderRadius: 12, padding: 12 }}>
          <Ionicons name="repeat" size={20} color={cores.primaria} />
          <Text style={{ flex: 1, color: cores.texto }}>
            Repetindo seu pedido com <Text style={{ fontWeight: '700' }}>{modelo.prestadorNome.split(' ')[0]}</Text>. Confira a data e o horário.
          </Text>
        </View>
      )}
      {topo}
      <SeletorPet
        valor={petId}
        onChange={setPetId}
        {...(servicoAceitaVariosPets(tipo) && { outros: outrosPetIds, onOutros: setOutrosPetIds })}
      />
      {outrosPetIds.length > 0 && (
        <Texto suave tamanho={13}>
          Só aparecem prestadores que aceitam mais de um pet; cada pet a mais tem um acréscimo no preço.
        </Texto>
      )}
      {extra}
      <SeletorDataHora valor={quando} onChange={setQuando} duracaoMin={duracaoMin ?? 60} hospedagem={tipo === 'petsitter'} />
      {petShop?.horario ? (
        <Texto suave tamanho={13}>
          Pet shop aberto: {petShop.horario}. Agende para o pet chegar com a loja aberta.
        </Texto>
      ) : null}
      {petShop && quando && (lojaPausadaEm(petShop, quando) ?? lojaFechadaEm(petShop.semana, quando)) ? (
        <Erro>{lojaPausadaEm(petShop, quando) ?? lojaFechadaEm(petShop.semana, quando)}</Erro>
      ) : null}
      {recorrente && <SeletorRecorrencia valor={repetir} onChange={setRepetir} inicio={quando} />}
      {entrega !== 'tutor' && <CampoEndereco valor={endereco} onChange={setEndereco} />}
      <Campo
        rotulo="Observações (opcional)"
        value={observacoes}
        onChangeText={setObservacoes}
        multiline
        maxLength={500}
        placeholder="Ex.: ele é dócil, mas não se dá bem com outros cães machos."
      />
    </Tela>
  );
}
