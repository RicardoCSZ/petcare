import { doc, getDoc } from 'firebase/firestore';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { useAuth } from '@/context/AuthContext';
import { lojaFechadaEm } from '@/lib/agenda';
import { lojaPausadaEm } from '@/lib/lojas';
import { criarAgendamentoLoja } from '@/lib/agendamentos';
import { db } from '@/lib/firebase';
import { brl, dataHora, textoServicosPetShop } from '@/lib/format';
import { confirm, notify } from '@/lib/notify';
import type { Pet, PetShop, ServicoPetShop } from '@/lib/types';

import { SeletorDataHora, SeletorPet } from './seletores';
import { Botao, Campo, Erro, Tela, Texto } from './ui';

/** O tutor leva o pet ao pet shop (sem motorista): pet, dia e hora, recado. Fica agendado na hora. */
export function FormLevarLoja({ loja, servicos, preco, topo }: { loja: PetShop; servicos: ServicoPetShop[]; preco: number; topo?: ReactNode }) {
  const { perfil } = useAuth();
  const [petId, setPetId] = useState<string>();
  const [quando, setQuando] = useState<Date | null>(null);
  const [observacoes, setObservacoes] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const fechada = quando ? (lojaPausadaEm(loja, quando) ?? lojaFechadaEm(loja.semana, quando)) : null;

  async function agendar() {
    setErro('');
    if (!perfil) return;
    if (!petId) return setErro('Escolha o pet.');
    if (!quando) return setErro('Escolha data e horário.');
    if (quando.getTime() <= Date.now()) return setErro('Escolha um horário no futuro.');
    if (fechada) return setErro(`${fechada}${loja.horario ? ` Funcionamento: ${loja.horario}.` : ''}`);
    setEnviando(true);
    try {
      const snap = await getDoc(doc(db, 'pets', petId));
      const pet = { id: snap.id, ...snap.data() } as Pet;
      const ok = await confirm(
        'Confirmar agendamento',
        `${pet.nome} no ${loja.nome}, ${dataHora(quando)}: ${textoServicosPetShop(servicos, loja.nomesProprios)}, ${brl(preco)} pagos na loja.\nVocê leva e busca o pet.`,
        'Agendar',
      );
      if (!ok) return;
      const id = await criarAgendamentoLoja({ tutor: perfil, pet, loja, servicos, quando, observacoes });
      notify('Agendado ✅', `Leve ${pet.nome} ao ${loja.nome} em ${dataHora(quando)}.`);
      router.replace({ pathname: '/agendamento-loja/[id]', params: { id } });
    } catch {
      setErro('Não foi possível agendar. Confira os dados e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela rodape={<Botao titulo={`Agendar · ${brl(preco)}`} carregando={enviando} onPress={agendar} />}>
      {topo}
      <SeletorPet valor={petId} onChange={setPetId} />
      <SeletorDataHora valor={quando} onChange={setQuando} duracaoMin={60} />
      {loja.horario ? (
        <Texto suave tamanho={13}>
          Pet shop aberto: {loja.horario}. O pet precisa chegar com a loja aberta.
        </Texto>
      ) : null}
      {fechada ? <Erro>{fechada}</Erro> : null}
      <Campo rotulo="Recado para a loja (opcional)" value={observacoes} onChangeText={setObservacoes} multiline maxLength={500} placeholder="Ex.: ele tem medo de secador" />
      <Texto suave tamanho={13}>
        Os serviços são pagos direto na loja. O agendamento fica confirmado na hora, e você pode cancelar até o pet chegar.
      </Texto>
      {erro ? <Erro>{erro}</Erro> : null}
    </Tela>
  );
}
