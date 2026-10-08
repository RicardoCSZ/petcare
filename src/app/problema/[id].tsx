import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Chips, Erro, Rotulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedido } from '@/lib/api';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import {
  DESCRICAO_MAX,
  DESCRICAO_MIN,
  URGENTES,
  categoriaLabel,
  categoriasPara,
  relatarProblema,
  type CategoriaProblema,
} from '@/lib/problemas';
import { EMAIL_SUPORTE } from '@/lib/termos';

/** Relatar um problema num pedido (tutor ou prestador). Vai só para a equipe do PetCare. */
export default function RelatarProblema() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const pedido = useWatch(watchPedido, [id]);
  const [categoria, setCategoria] = useState<CategoriaProblema>();
  const [descricao, setDescricao] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (pedido === undefined || !user) return <Carregando />;
  if (!pedido) return <Tela><Texto>Pedido não encontrado.</Texto></Tela>;

  const papel = user.uid === pedido.tutorId ? 'tutor' : 'prestador';
  const outro = papel === 'tutor' ? pedido.prestadorNome : pedido.tutorNome;

  async function enviar() {
    setErro('');
    if (!categoria) return setErro('Escolha o tipo de problema.');
    if (descricao.trim().length < DESCRICAO_MIN) return setErro('Conte o que aconteceu (pelo menos algumas palavras).');
    setEnviando(true);
    try {
      await relatarProblema(pedido!, user!.uid, categoria, descricao);
      notify('Relato enviado', 'Nossa equipe vai analisar e responder por aqui. Obrigado por avisar.');
      router.back();
    } catch {
      setErro('Não foi possível enviar. Você já relatou um problema neste pedido?');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela rodape={<Botao titulo="Enviar relato" variante="perigo" carregando={enviando} onPress={enviar} />}>
      <Texto suave>
        Pedido com {outro} · {pedido.pet.nome} · {dataHora(pedido.agendadoPara)}
      </Texto>
      <Texto>Só a equipe do PetCare vê este relato. {outro.split(' ')[0]} não é avisado(a).</Texto>

      <Rotulo obrigatorio>O que aconteceu?</Rotulo>
      <Chips valor={categoria} onChange={setCategoria} opcoes={categoriasPara[papel].map((c) => ({ valor: c, rotulo: categoriaLabel[c] }))} />

      {categoria && URGENTES.includes(categoria) && (
        <Cartao style={{ backgroundColor: cores.perigoClaro, borderColor: cores.perigoClaro, gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Ionicons name="alert-circle" size={20} color={cores.perigo} />
            <Text style={{ fontWeight: '800', color: cores.perigo }}>Urgente? Aja agora</Text>
          </View>
          <Texto>
            {categoria === 'pet_ferido'
              ? 'Leve o pet a um veterinário de plantão e avise a outra pessoa pelo chat ou telefone.'
              : 'Avise a outra pessoa agora pelo chat ou telefone, procure nos arredores e divulgue a foto do pet nos grupos do bairro.'}{' '}
            O relato ajuda nossa equipe a acompanhar, mas não substitui essa ação imediata.
          </Texto>
        </Cartao>
      )}

      <Campo
        rotulo="Descreva"
        value={descricao}
        onChangeText={setDescricao}
        multiline
        maxLength={DESCRICAO_MAX}
        placeholder="O que aconteceu, quando e como você está agora."
      />
      <Texto suave tamanho={13}>
        {descricao.length}/{DESCRICAO_MAX} · Dúvidas: {EMAIL_SUPORTE}
      </Texto>
      <Erro>{erro}</Erro>
    </Tela>
  );
}
