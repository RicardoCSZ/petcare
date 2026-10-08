import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';

import { SeletorFoto } from '@/components/seletor-foto';
import { Botao, Campo, ChipsMulti, Erro, Linha, Rotulo, Select, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { salvarPet, watchPet } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import type { Especie, Porte, Sexo } from '@/lib/types';

const especies: { valor: Especie; rotulo: string }[] = [
  { valor: 'cachorro', rotulo: 'Cachorro' },
  { valor: 'gato', rotulo: 'Gato' },
  { valor: 'outro', rotulo: 'Outro' },
];
const sexos: { valor: Sexo; rotulo: string }[] = [
  { valor: 'macho', rotulo: 'Macho' },
  { valor: 'femea', rotulo: 'Fêmea' },
];
const portes: { valor: Porte; rotulo: string }[] = [
  { valor: 'pequeno', rotulo: 'Pequeno' },
  { valor: 'medio', rotulo: 'Médio' },
  { valor: 'grande', rotulo: 'Grande' },
];
const idades = [
  { valor: '0', rotulo: 'Menos de 1 ano' },
  ...Array.from({ length: 20 }, (_, i) => ({ valor: String(i + 1), rotulo: `${i + 1} ${i ? 'anos' : 'ano'}` })),
];
const temperamentos = ['Dócil', 'Brincalhão', 'Calmo', 'Agitado', 'Tímido', 'Reativo com outros animais'].map((t) => ({ valor: t, rotulo: t }));
const vacinasComuns: Record<Especie, string[]> = {
  cachorro: ['V8', 'V10', 'Antirrábica', 'Gripe canina', 'Giárdia', 'Leishmaniose'],
  gato: ['V3', 'V4', 'V5', 'Antirrábica', 'FeLV'],
  outro: ['Antirrábica'],
};

/** Tela 4 — Cadastro do pet (2 etapas). Com ?id=… edita um existente. */
export default function FormPet() {
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existente = useWatch(watchPet, id ? [id] : null);

  const [etapa, setEtapa] = useState<1 | 2>(1);
  const [foto, setFoto] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [especie, setEspecie] = useState<Especie>('cachorro');
  const [raca, setRaca] = useState('');
  const [sexo, setSexo] = useState<Sexo>();
  const [idade, setIdade] = useState<string>();
  const [peso, setPeso] = useState('');
  const [porte, setPorte] = useState<Porte>();
  const [temperamento, setTemperamento] = useState<string>();
  const [vacinas, setVacinas] = useState<string[]>([]);
  const [outrasVacinas, setOutrasVacinas] = useState('');
  const [castrado, setCastrado] = useState(false);
  const [necessidades, setNecessidades] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [vet, setVet] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!existente) return;
    const comuns = vacinasComuns[existente.especie];
    setFoto(existente.foto ?? null);
    setNome(existente.nome);
    setEspecie(existente.especie);
    setRaca(existente.raca);
    setSexo(existente.sexo);
    setIdade(String(Math.floor(existente.idadeAnos)));
    setPeso(existente.pesoKg ? String(existente.pesoKg).replace('.', ',') : '');
    setPorte(existente.porte);
    setTemperamento(existente.temperamento || undefined);
    setVacinas(existente.vacinas.filter((v) => comuns.includes(v)));
    setOutrasVacinas(existente.vacinas.filter((v) => !comuns.includes(v)).join(', '));
    setCastrado(existente.castrado);
    setNecessidades(existente.necessidadesEspeciais ?? '');
    setObservacoes(existente.observacoes ?? '');
    setVet(existente.contatoVeterinario ?? '');
  }, [existente]);

  function proximo() {
    setErro('');
    if (!nome.trim() || !raca.trim() || !sexo || idade == null || !peso.trim() || !porte) {
      return setErro('Preencha os campos obrigatórios (*).');
    }
    setEtapa(2);
  }

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      const petId = await salvarPet(
        {
          donoId: user!.uid,
          foto,
          nome: nome.trim(),
          especie,
          raca: raca.trim(),
          sexo: sexo!,
          idadeAnos: Number(idade) || 0,
          pesoKg: Number(peso.replace(',', '.')) || 0,
          porte: porte!,
          temperamento: temperamento ?? '',
          vacinas: [
            ...vacinas,
            ...outrasVacinas
              .split(',')
              .map((v) => v.trim())
              .filter(Boolean),
          ],
          castrado,
          necessidadesEspeciais: necessidades.trim() || undefined,
          observacoes: observacoes.trim() || undefined,
          contatoVeterinario: vet.trim() || undefined,
        },
        id,
      );
      if (id) router.back();
      else router.replace(`/pet/${petId}`);
    } catch {
      setErro('Não foi possível salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  if (etapa === 1) {
    return (
      <Tela fundo="#fff" rodape={<><Erro>{erro}</Erro><Botao titulo="Próximo" onPress={proximo} /></>}>
        <SeletorFoto foto={foto} onChange={setFoto} titulo="Foto do pet" />
        <Campo rotulo="Nome do pet" obrigatorio value={nome} onChangeText={setNome} placeholder="Ex.: Thor" />
        <Select rotulo="Espécie" obrigatorio valor={especie} opcoes={especies} onChange={setEspecie} />
        <Campo rotulo="Raça" obrigatorio value={raca} onChangeText={setRaca} placeholder="Ex.: Golden Retriever ou SRD" />
        <Linha style={{ alignItems: 'flex-start' }}>
          <Select rotulo="Sexo" obrigatorio valor={sexo} opcoes={sexos} onChange={setSexo} />
          <Select rotulo="Idade" obrigatorio valor={idade} opcoes={idades} onChange={setIdade} />
        </Linha>
        <Linha style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Campo rotulo="Peso (kg)" obrigatorio value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="32" />
          </View>
          <Select rotulo="Porte" obrigatorio valor={porte} opcoes={portes} onChange={setPorte} />
        </Linha>
        <Select rotulo="Temperamento" valor={temperamento} opcoes={temperamentos} onChange={setTemperamento} />
      </Tela>
    );
  }

  return (
    <Tela
      fundo="#fff"
      rodape={
        <>
          <Erro>{erro}</Erro>
          <Botao titulo="Salvar pet" onPress={salvar} carregando={salvando} />
          <Botao titulo="Voltar" variante="claro" onPress={() => setEtapa(1)} />
        </>
      }>
      <Rotulo>Vacinas</Rotulo>
      <ChipsMulti valor={vacinas} onChange={setVacinas} opcoes={vacinasComuns[especie].map((v) => ({ valor: v, rotulo: v }))} />
      <Campo value={outrasVacinas} onChangeText={setOutrasVacinas} placeholder="Outras vacinas (separadas por vírgula)" />
      <Linha>
        <Texto negrito>Castrado</Texto>
        <Switch value={castrado} onValueChange={setCastrado} trackColor={{ true: cores.primaria }} />
      </Linha>
      <Campo rotulo="Necessidades especiais" value={necessidades} onChangeText={setNecessidades} multiline placeholder="Ex.: toma remédio às 18h" />
      <Campo rotulo="Observações" value={observacoes} onChangeText={setObservacoes} multiline placeholder="Ex.: não gosta de outros cães machos" />
      <Campo rotulo="Contato do veterinário" value={vet} onChangeText={setVet} keyboardType="phone-pad" placeholder="(11) 90000-0000" />
    </Tela>
  );
}
