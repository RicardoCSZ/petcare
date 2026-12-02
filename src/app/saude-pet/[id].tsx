import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Chips, Erro, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPet } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import {
  TIPOS_SAUDE,
  apagarLembreteSaude,
  concluirLembreteSaude,
  criarLembreteSaude,
  situacao,
  watchLembretesSaude,
  type LembreteSaude,
  type TipoSaude,
} from '@/lib/saude';

function mascaraData(t: string) {
  const d = t.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "25/12/2026" → Date às 9h (null se inválida). */
function lerData(t: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 9, 0, 0);
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** Lembretes de saúde de um pet: vacina, vermífugo, antipulgas, banho, consulta, remédio. */
export default function SaudePet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const pet = useWatch(watchPet, [id]);
  const todos = useWatch(watchLembretesSaude, user ? [user.uid] : null);
  const [tipo, setTipo] = useState<TipoSaude>('vacina');
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState('');
  const [repetir, setRepetir] = useState(true);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (pet === undefined || todos === undefined) return <Carregando />;
  if (!pet || !user) return <Redirect href="/" />;
  if (pet.donoId !== user.uid) return <Redirect href={`/pet/${pet.id}`} />;

  const lista = todos.filter((l) => l.petId === pet.id);
  const intervalo = TIPOS_SAUDE[tipo].repetirDias;

  async function adicionar() {
    setErro('');
    const quando = lerData(data);
    if (!quando) return setErro('Data inválida (dd/mm/aaaa).');
    if (quando.getTime() < Date.now() - 86_400_000) return setErro('Escolha hoje ou uma data futura.');
    setSalvando(true);
    try {
      await criarLembreteSaude({
        donoId: user!.uid,
        petId: pet!.id,
        petNome: pet!.nome,
        tipo,
        titulo: titulo.trim() || `${TIPOS_SAUDE[tipo].rotulo} de ${pet!.nome}`,
        proxima: quando,
        repetirDias: repetir ? intervalo : null,
      });
      setTitulo('');
      setData('');
      notify('Lembrete criado', 'Você recebe um aviso no celular na data.');
    } catch {
      setErro('Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function feito(l: LembreteSaude) {
    await concluirLembreteSaude(l).catch(() => notify('Erro', 'Não foi possível atualizar.'));
  }

  async function apagar(l: LembreteSaude) {
    if (await confirm('Apagar lembrete', `Apagar "${l.titulo}"?`, 'Apagar')) await apagarLembreteSaude(l.id).catch(() => {});
  }

  return (
    <Tela>
      <Subtitulo>Saúde de {pet.nome}</Subtitulo>
      {lista.length === 0 && <Texto suave>Nenhum lembrete ainda. Cadastre vacinas, vermífugo e banhos para receber avisos.</Texto>}
      {lista.map((l) => {
        const s = situacao(l);
        const def = TIPOS_SAUDE[l.tipo];
        return (
          <Cartao key={l.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name={def.icone as NomeIcone} size={22} color={cores.primaria} />
              <View style={{ flex: 1 }}>
                <Texto negrito>{l.titulo}</Texto>
                <Text style={{ color: s.cor, fontWeight: '600' }}>
                  {s.texto}
                  {l.repetirDias ? ` · repete a cada ${l.repetirDias} dias` : ''}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Botao titulo={l.repetirDias ? 'Feito: próxima' : 'Feito'} variante="secundario" onPress={() => feito(l)} />
              </View>
              {l.tipo === 'banho' && (
                <View style={{ flex: 1 }}>
                  <Botao titulo="Agendar banho" onPress={() => router.push('/solicitar/petshop')} />
                </View>
              )}
            </View>
            <Text onPress={() => apagar(l)} style={{ color: cores.perigo, fontWeight: '700' }}>
              Apagar
            </Text>
          </Cartao>
        );
      })}

      <Subtitulo>Novo lembrete</Subtitulo>
      <Chips opcoes={(Object.keys(TIPOS_SAUDE) as TipoSaude[]).map((t) => ({ valor: t, rotulo: TIPOS_SAUDE[t].rotulo }))} valor={tipo} onChange={setTipo} />
      <Campo rotulo="Descrição (opcional)" value={titulo} onChangeText={setTitulo} placeholder={`Ex.: ${tipo === 'vacina' ? 'V10 / antirrábica' : TIPOS_SAUDE[tipo].rotulo}`} maxLength={60} />
      <Campo rotulo="Data" value={data} onChangeText={(t) => setData(mascaraData(t))} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
      {intervalo ? (
        <Chips
          opcoes={[
            { valor: 'sim', rotulo: `Repetir a cada ${intervalo} dias` },
            { valor: 'nao', rotulo: 'Uma vez só' },
          ]}
          valor={repetir ? 'sim' : 'nao'}
          onChange={(v) => setRepetir(v === 'sim')}
        />
      ) : null}
      <Erro>{erro}</Erro>
      <Botao titulo="Adicionar lembrete" carregando={salvando} onPress={adicionar} />
    </Tela>
  );
}
