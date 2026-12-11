import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Erro, Rotulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchPedido } from '@/lib/api';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import {
  DESCRICAO_MAX,
  DESCRICAO_MIN,
  categoriaLabel,
  categoriasPara,
  relatarProblema,
  type CategoriaProblema,
} from '@/lib/problemas';
import { EMAIL_SUPORTE } from '@/lib/termos';

/** Relatar um problema num pedido (tutor ou prestador). Vai só para a equipe do Petrilha. */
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
      notify('Relato recebido', 'A equipe do Petrilha vai analisar. Você acompanha o protocolo e a resposta em Perfil > Meus relatos de problema.');
      router.replace('/meus-problemas');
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

      {/* Emergência primeiro: o app não é um serviço de emergência. */}
      <Cartao style={{ backgroundColor: cores.perigoClaro, borderColor: cores.perigoClaro, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Ionicons name="warning" size={20} color={cores.perigo} />
          <Text style={{ flex: 1, fontWeight: '800', color: cores.perigo }}>Risco imediato? Aja agora</Text>
        </View>
        <Texto tamanho={13}>
          O relato é analisado pela equipe, mas não é um serviço de emergência. Se {papel === 'prestador' ? 'você ou o pet corre' : 'o pet corre'} perigo agora, procure um veterinário de
          plantão e, em caso de violência ou crime, chame a polícia{papel === 'prestador' ? ' e, se puder, saia do local' : ''}.
        </Texto>
        <Botao titulo="Polícia 190" variante="perigo" onPress={() => Linking.openURL('tel:190')} />
      </Cartao>

      <Rotulo obrigatorio>O que aconteceu?</Rotulo>
      <View style={{ gap: 2 }}>
        {categoriasPara[papel].map((c) => {
          const ativo = categoria === c;
          return (
            <Pressable
              key={c}
              onPress={() => setCategoria(c)}
              accessibilityRole="radio"
              accessibilityState={{ checked: ativo }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
              <Ionicons name={ativo ? 'radio-button-on' : 'radio-button-off'} size={20} color={ativo ? cores.primaria : cores.textoSuave} />
              <Text style={{ flex: 1, color: cores.texto, fontSize: 15 }}>{categoriaLabel[c]}</Text>
            </Pressable>
          );
        })}
      </View>

      {(categoria === 'pet_ferido' || categoria === 'pet_perdido') && (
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
        placeholder="Conte com detalhes: quando, onde e o que aconteceu. Não precisa de provas para relatar."
      />
      <Texto suave tamanho={13}>
        {descricao.length}/{DESCRICAO_MAX} · Dúvidas: {EMAIL_SUPORTE}
      </Texto>
      <Texto suave tamanho={13}>
        Você recebe um número de protocolo. A pessoa relatada não é avisada pelo app.{' '}
        {papel === 'prestador' ? 'A equipe analisa e toma as providências. Você não é obrigado(a) a continuar um serviço em que se sinta inseguro(a).' : 'A equipe analisa e toma as providências.'}
      </Texto>
      <Erro>{erro}</Erro>
    </Tela>
  );
}
