import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { Botao, Tela, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { EMAIL_SUPORTE } from '@/lib/termos';

type Pergunta = { p: string; r: string };

const TUTOR: Pergunta[] = [
  {
    p: 'Como peço um passeio, transporte ou hospedagem?',
    r: 'Na tela inicial, escolha o serviço, o pet, a data e o horário. Depois escolha o prestador na lista: você vê o preço, a nota e a distância antes de enviar. O prestador tem até 48 horas (ou até o horário do serviço) para responder.',
  },
  {
    p: 'Posso marcar um passeio fixo toda semana?',
    r: 'Sim. No pedido de passeio, ligue "Repetir toda semana", escolha os dias e por quantas semanas. O app cria um pedido por data e o prestador pode aceitar a série inteira. Você cancela os próximos quando quiser.',
  },
  {
    p: 'Dá para levar mais de um pet no mesmo passeio?',
    r: 'Sim, até 3 pets em passeios e hospedagens, com prestadores que cobram "pet adicional". Escolha os pets no início do pedido.',
  },
  {
    p: 'Como acompanho o serviço?',
    r: 'Na tela do pedido aparecem as etapas, o check-in (quando o prestador chega para buscar o pet), o mapa ao vivo durante passeios e transportes, as fotos e o check-out na devolução. Você recebe notificações a cada etapa.',
  },
  {
    p: 'Quando o prestador vê meu endereço e telefone?',
    r: 'Só depois de aceitar o pedido, e apenas enquanto o serviço está em andamento. Antes disso ele vê só o bairro.',
  },
  {
    p: 'Como avalio o prestador?',
    r: 'Quando o serviço é concluído, a avaliação aparece na tela do pedido. A nota entra na média do perfil dele.',
  },
  {
    p: 'Aconteceu um problema. O que faço?',
    r: 'Em urgência (pet ferido ou perdido), aja na hora: veterinário de plantão e contato pelo chat ou telefone. Depois, na tela do pedido, toque em "Relatar um problema". Só a equipe do Petrilha vê o relato.',
  },
  {
    p: 'Como pago?',
    r: 'O pagamento é combinado e feito direto com o prestador; o Petrilha não cobra taxa sobre os serviços. O app mostra o valor antes de você enviar o pedido.',
  },
];

const PRESTADOR: Pergunta[] = [
  {
    p: 'Como recebo pedidos?',
    r: 'Os pedidos chegam na tela inicial com notificação. Você vê o pet, o horário, o bairro e o valor para aceitar ou recusar. Sem resposta em 48 horas (ou até o horário do serviço), o pedido expira e conta como "sem resposta" no seu perfil.',
  },
  {
    p: 'Como defino meus horários?',
    r: 'Na aba Agenda: dias da semana, horários e folgas. Os tutores só conseguem pedir nos horários livres.',
  },
  {
    p: 'Como funcionam o check-in e o check-out?',
    r: 'Ao chegar para buscar o pet, toque em "Cheguei: check-in". Ao devolver, "Devolvi: check-out e concluir". O app confere que você está a até 300 m do endereço e guarda só a distância.',
  },
  {
    p: 'O tutor vê onde estou?',
    r: 'Durante passeios e transportes, com a tela do pedido aberta, sua posição é compartilhada com o tutor daquele pedido. Fora disso, não.',
  },
  {
    p: 'Como defino preços, pets e portes que atendo?',
    r: 'Em Meus dados: preços de cada serviço, preço do pet adicional (em branco = um pet por pedido), espécies e portes. Pedidos de pets fora disso não chegam até você.',
  },
  {
    p: 'Como ganho o selo "Verificado"?',
    r: 'Envie seus documentos em Perfil › Documentos e verificação. A equipe do Petrilha confere e libera o selo, e você aparece primeiro para os tutores.',
  },
];

/** Central de ajuda: perguntas frequentes por papel e contato com o suporte. */
export default function Ajuda() {
  const { perfil } = useAuth();
  const perguntas = perfil?.papel === 'prestador' ? PRESTADOR : TUTOR;
  const [aberta, setAberta] = useState<number | null>(0);

  return (
    <Tela>
      <Pressable
        onPress={() => router.push({ pathname: '/boas-vindas', params: { rever: '1' } })}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cores.primariaClara, borderRadius: 14, padding: 12 }}>
        <Ionicons name="play-circle-outline" size={22} color={cores.primaria} />
        <Text style={{ flex: 1, color: cores.primaria, fontWeight: '700' }}>Ver a apresentação do app</Text>
        <Ionicons name="chevron-forward" size={18} color={cores.primaria} />
      </Pressable>
      <View>
        {perguntas.map((item, i) => (
          <Pressable
            key={item.p}
            onPress={() => setAberta(aberta === i ? null : i)}
            accessibilityRole="button"
            accessibilityState={{ expanded: aberta === i }}
            style={{ borderBottomWidth: 1, borderBottomColor: cores.borda, paddingVertical: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ flex: 1, fontWeight: '600', color: cores.texto, fontSize: 15 }}>{item.p}</Text>
              <Ionicons name={aberta === i ? 'chevron-up' : 'chevron-down'} size={18} color={cores.textoSuave} />
            </View>
            {aberta === i ? <Text style={{ color: cores.textoSuave, marginTop: 8, lineHeight: 21 }}>{item.r}</Text> : null}
          </Pressable>
        ))}
      </View>
      <Botao titulo="Falar com o suporte" icone={<Ionicons name="help-buoy-outline" size={18} color="#fff" />} onPress={() => router.push('/suporte')} />
      <Botao
        titulo="Mandar e-mail"
        variante="claro"
        icone={<Ionicons name="mail-outline" size={18} color={cores.primaria} />}
        onPress={() => Linking.openURL(`mailto:${EMAIL_SUPORTE}?subject=${encodeURIComponent('Ajuda Petrilha')}`)}
      />
    </Tela>
  );
}
