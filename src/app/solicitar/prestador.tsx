import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { CartaoPrestador } from '@/components/cartao-prestador';
import { Abas, Avatar, Botao, Carregando, Cartao, Erro, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fimDoServico, motivoIndisponivel, verificarDisponibilidade, watchOcupacoesFuturas } from '@/lib/agenda';
import { watchMeusPets, watchPrestadores } from '@/lib/api';
import { atendePet, motivoNaoAtende } from '@/lib/atendimento';
import { distanciaKm } from '@/lib/geo';
import { watchFavoritos } from '@/lib/favoritos';
import { dataHora, servicoLabel, textoDuracao } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { enviarRascunho, lerRascunho, precoDo } from '@/lib/rascunho';
import { resumoSerie } from '@/lib/serie';
import type { Perfil } from '@/lib/types';

type Ordem = 'todos' | 'perto' | 'favoritos' | 'avaliacao' | 'preco';

/** Tela 7 — Escolha do prestador. */
export default function EscolherPrestador() {
  const rascunho = lerRascunho();
  const { user, perfil, contato } = useAuth();
  const prestadores = useWatch(watchPrestadores, rascunho ? [rascunho.tipo] : null);
  const ocupacoes = useWatch(watchOcupacoesFuturas, []);
  const meusPets = useWatch(watchMeusPets, user ? [user.uid] : null);
  const pet = meusPets ? (meusPets.find((x) => x.id === rascunho?.petId) ?? null) : undefined;
  const outrosPets = (meusPets ?? []).filter((x) => rascunho?.outrosPetIds?.includes(x.id));
  const favoritos = useWatch(watchFavoritos, user ? [user.uid] : null) ?? [];
  const [ordem, setOrdem] = useState<Ordem>('todos');
  const [enviando, setEnviando] = useState<string>();
  const [erro, setErro] = useState('');

  if (!rascunho) return <Redirect href="/" />; // recarregou a página no meio do pedido
  if (!prestadores || !ocupacoes || pet === undefined) return <Carregando />;

  const r = rascunho;
  // Série: precisa estar livre em todas as datas.
  const datas = r.datas ?? [r.quando];
  const motivo = (p: Perfil) => {
    const dele = ocupacoes.filter((o) => o.prestadorId === p.id);
    for (const d of datas) {
      const m = verificarDisponibilidade(p.agenda, dele, d, fimDoServico(d, r.duracaoMin), r.tipo === 'petsitter');
      if (m) return m;
    }
    return null;
  };
  // Só quem oferece esta variação do serviço e atende este pet (espécie e porte).
  const candidatos = prestadores.filter((p) => p.id !== user?.uid && precoDo(p, r) != null && [pet, ...outrosPets].every((x) => !x || atendePet(p, x)));
  const indisponiveis = candidatos.filter((p) => motivo(p));
  const ehFav = (p: Perfil) => favoritos.includes(p.id);
  const km = (p: Perfil) => (perfil?.geo && p.geo ? distanciaKm(perfil.geo, p.geo) : null);
  const kmOuLonge = (p: Perfil) => km(p) ?? Infinity;
  const lista = candidatos
    .filter((p) => !motivo(p))
    .filter((p) => ordem !== 'favoritos' || ehFav(p))
    .sort((a, b) =>
      ordem === 'avaliacao'
        ? (b.avaliacao ?? 0) - (a.avaliacao ?? 0)
        : ordem === 'preco'
          ? (precoDo(a, r) ?? 0) - (precoDo(b, r) ?? 0)
          : ordem === 'perto'
            ? kmOuLonge(a) - kmOuLonge(b)
            : Number(ehFav(b)) - Number(ehFav(a)), // "Todos": favoritos primeiro; depois verificados (ordem de watchPrestadores)
    );

  // Repetir pedido: o prestador do pedido original, se ele atende este serviço e está livre.
  const preferido = r.prestadorPreferido;
  const preferidoPerfil = preferido ? candidatos.find((p) => p.id === preferido.id) : undefined;
  const preferidoNaoAtende = preferido && pet && !preferidoPerfil ? prestadores.find((p) => p.id === preferido.id) : undefined;
  const motivoPreferido = preferidoPerfil ? motivo(preferidoPerfil) : null;
  const preferidoLivre = preferidoPerfil && !motivoPreferido ? preferidoPerfil : null;

  async function selecionar(p: Perfil) {
    setErro('');
    setEnviando(p.id);
    try {
      const id = await enviarRascunho(perfil!, contato, p);
      if (id) {
        router.dismissAll();
        router.push(`/pedido/${id}`);
      }
    } catch {
      setErro('Não foi possível enviar o pedido. Volte e confira data e horário.');
    } finally {
      setEnviando(undefined);
    }
  }

  return (
    <Tela>
      <Abas
        valor={ordem}
        onChange={setOrdem}
        opcoes={[
          { valor: 'todos', rotulo: 'Todos' },
          { valor: 'perto', rotulo: 'Perto' },
          { valor: 'favoritos', rotulo: '❤ Favoritos' },
          { valor: 'avaliacao', rotulo: 'Avaliações' },
          { valor: 'preco', rotulo: 'Preço' },
        ]}
      />
      <Texto suave tamanho={13}>
        {servicoLabel[r.tipo].titulo}
        {r.duracaoMin && r.tipo === 'passeio' ? ` de ${textoDuracao(r.duracaoMin)}` : ''} · {r.datas ? resumoSerie(r.datas) : dataHora(r.quando)}
      </Texto>
      {r.datas && (
        <Texto suave tamanho={13}>
          Preços por passeio. Aparecem só prestadores livres em todas as {r.datas.length} datas.
        </Texto>
      )}
      <Erro>{erro}</Erro>
      {preferido && (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: preferidoLivre ? cores.primariaClara : cores.avisoClaro, borderRadius: 12, padding: 12 }}>
          <Ionicons name={preferidoLivre ? 'repeat' : 'alert-circle-outline'} size={20} color={preferidoLivre ? cores.primaria : cores.aviso} />
          <Text style={{ flex: 1, color: cores.texto }}>
            {preferidoLivre
              ? `${preferido.nome.split(' ')[0]} atendeu seu último pedido e está livre neste horário.`
              : preferidoNaoAtende && pet && motivoNaoAtende(preferidoNaoAtende, pet)
                ? `${preferido.nome.split(' ')[0]} agora: ${motivoNaoAtende(preferidoNaoAtende, pet)!.toLowerCase()}. Escolha outro prestador.`
                : `${preferido.nome.split(' ')[0]} não está livre neste horário${motivoPreferido ? ` (${motivoIndisponivel[motivoPreferido].toLowerCase()})` : ''}. Escolha outro prestador ou volte e mude o horário.`}
          </Text>
        </View>
      )}
      {preferidoLivre && (
        <Botao
          titulo={`Enviar de novo para ${preferido!.nome.split(' ')[0]}`}
          carregando={enviando === preferido!.id}
          icone={<Ionicons name="repeat" size={18} color="#fff" />}
          onPress={() => selecionar(preferidoLivre)}
        />
      )}
      {lista.length === 0 && (
        <Texto suave>
          {ordem === 'favoritos'
            ? 'Nenhum favorito livre neste horário.'
            : indisponiveis.length
            ? 'Nenhum prestador livre neste horário. Volte e tente outro dia ou hora.'
            : `Nenhum prestador disponível para este serviço${pet ? ` que atenda ${pet.nome}` : ''} ainda.`}
        </Texto>
      )}
      {lista.map((p) => (
        <CartaoPrestador key={p.id} prestador={p} preco={precoDo(p, r)} distanciaKm={km(p)} ocupado={enviando === p.id} onSelecionar={() => selecionar(p)} />
      ))}
      {indisponiveis.length > 0 && (
        <>
          <Subtitulo>Indisponíveis neste horário</Subtitulo>
          {indisponiveis.map((p) => (
            <Cartao key={p.id} onPress={() => router.push(`/prestador-perfil/${p.id}`)} style={{ opacity: 0.6, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar foto={p.foto} nome={p.nome} tamanho={40} />
              <View style={{ flex: 1 }}>
                <Texto negrito>{p.nome}</Texto>
                <Texto suave tamanho={13}>
                  {motivoIndisponivel[motivo(p)!]}
                </Texto>
              </View>
            </Cartao>
          ))}
        </>
      )}
    </Tela>
  );
}
