import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BotaoFavorito } from '@/components/botao-favorito';
import { ItemAvaliacao } from '@/components/lista-avaliacoes';
import { Avatar, Botao, Carregando, Cartao, Erro, Link, Nota, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { SelosServicos } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { resumoAgenda } from '@/lib/agenda';
import { watchPerfil, watchPet, watchReviews } from '@/lib/api';
import { motivoNaoAtende, textoAtendimento } from '@/lib/atendimento';
import { brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { enviarRascunho, lerRascunho, precoDo } from '@/lib/rascunho';

function Numero({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{valor}</Text>
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

/** Tela 12 — Perfil do prestador. "Solicitar serviço" aparece quando há um pedido em montagem. */
export default function PerfilPrestador() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { perfil: eu, contato } = useAuth();
  const p = useWatch(watchPerfil, [id]);
  const reviews = useWatch(watchReviews, [id]);
  const rascunho = lerRascunho();
  const pet = useWatch(watchPet, rascunho && eu?.papel === 'tutor' ? [rascunho.petId] : null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  if (p === undefined || !reviews) return <Carregando />;
  if (!p || p.papel !== 'prestador') return <Tela><Texto>Prestador não encontrado.</Texto></Tela>;

  const naoAtende = pet ? motivoNaoAtende(p, pet) : null;
  const preco = rascunho && eu?.papel === 'tutor' && !naoAtende ? precoDo(p, rascunho) : null;
  const atende = textoAtendimento(p);

  async function solicitar() {
    setErro('');
    setEnviando(true);
    try {
      const pedidoId = await enviarRascunho(eu!, contato, p!);
      if (pedidoId) {
        router.dismissAll();
        router.push(`/pedido/${pedidoId}`);
      }
    } catch {
      setErro('Não foi possível enviar o pedido. Volte e confira data e horário.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela
      rodape={
        naoAtende && pet ? (
          <Texto cor={cores.aviso} negrito>
            {naoAtende}: não dá para pedir para {pet.nome}.
          </Texto>
        ) : preco != null ? (
          <>
            <Erro>{erro}</Erro>
            <Botao titulo={`Solicitar serviço · ${brl(preco)}`} carregando={enviando} onPress={solicitar} />
          </>
        ) : undefined
      }>
      <Cartao style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Avatar foto={p.foto} nome={p.nome} tamanho={76} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{p.nome}</Text>
            <Nota nota={p.avaliacao} total={p.aceitos ?? 0} rotulo="serviços" />
          </View>
          <BotaoFavorito prestadorId={p.id} tamanho={28} />
        </View>
        <SelosServicos servicos={p.servicos ?? []} />
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="ribbon-outline" size={18} color={cores.textoSuave} />
            <Texto>{p.anosExperiencia ?? 0} anos de experiência</Texto>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
            <Ionicons name="calendar-outline" size={18} color={cores.textoSuave} />
            <View style={{ flex: 1 }}>
              <Texto>{resumoAgenda(p.agenda)}</Texto>
            </View>
          </View>
          {atende && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="paw-outline" size={18} color={cores.textoSuave} />
              <Texto>{atende}</Texto>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="location-outline" size={18} color={cores.textoSuave} />
            <Texto>{[p.bairro, p.cidade].filter(Boolean).join(', ')}</Texto>
          </View>
          {p.verificado ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="checkmark-circle" size={18} color={cores.sucesso} />
              <Texto cor={cores.sucesso} negrito>
                Documentos verificados
              </Texto>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alert-circle-outline" size={18} color={cores.aviso} />
              <Texto cor={cores.aviso}>Documentos ainda não verificados</Texto>
            </View>
          )}
        </View>
      </Cartao>

      {p.bio ? (
        <View style={{ gap: 6 }}>
          <Subtitulo>Sobre</Subtitulo>
          <Texto suave>{p.bio}</Texto>
        </View>
      ) : null}

      <Cartao style={{ flexDirection: 'row' }}>
        <Numero valor={p.aceitos ?? 0} rotulo="Serviços" />
        <Numero valor={p.concluidos ?? 0} rotulo="Concluídos" />
        <Numero valor={p.cancelados ?? 0} rotulo="Cancelados" />
        <Numero valor={p.semResposta ?? 0} rotulo="Sem resposta" />
      </Cartao>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Subtitulo>Avaliações</Subtitulo>
        {reviews.length > 0 && <Link onPress={() => router.push(`/avaliacoes/${p.id}`)}>Ver todas</Link>}
      </View>
      {reviews.length === 0 ? (
        <Texto suave>Ainda sem avaliações.</Texto>
      ) : (
        <Cartao style={{ gap: 0, paddingVertical: 6 }}>
          {reviews.slice(0, 3).map((r) => (
            <ItemAvaliacao key={r.id} r={r} />
          ))}
        </Cartao>
      )}
    </Tela>
  );
}
