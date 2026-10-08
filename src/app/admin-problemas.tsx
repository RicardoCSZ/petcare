import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Link, Linha, Selo, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { URGENTES, analisarProblema, categoriaLabel, statusProblemaLabel, watchProblemasPendentes, type Problema } from '@/lib/problemas';

/** Admin: relatos de problema abertos/em análise, mais antigos primeiro (urgentes no topo). */
export default function AdminProblemas() {
  const { isAdmin, loading } = useAuth();
  const lista = useWatch(watchProblemasPendentes, isAdmin ? [] : null);

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!lista) return <Carregando />;

  const ordenada = [...lista].sort((a, b) => Number(URGENTES.includes(b.categoria)) - Number(URGENTES.includes(a.categoria)));

  return (
    <Tela>
      <Subtitulo>Problemas relatados ({lista.length})</Subtitulo>
      {lista.length === 0 && <Texto suave>Nenhum relato pendente. 🎉</Texto>}
      {ordenada.map((p) => (
        <CartaoProblema key={p.id} p={p} />
      ))}
    </Tela>
  );
}

function CartaoProblema({ p }: { p: Problema }) {
  const [resposta, setResposta] = useState(p.resposta ?? '');
  const [salvando, setSalvando] = useState(false);
  const urgente = URGENTES.includes(p.categoria);

  async function mudar(status: 'em_analise' | 'resolvido') {
    if (status === 'resolvido' && !resposta.trim()) return notify('Resposta', 'Escreva uma resposta para quem relatou.');
    setSalvando(true);
    try {
      await analisarProblema(p, status, resposta);
    } catch {
      notify('Erro', 'Não foi possível atualizar o relato.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Cartao style={{ gap: 8, borderColor: urgente ? cores.perigo : cores.borda, borderWidth: 1 }}>
      <Linha>
        <Texto negrito>{categoriaLabel[p.categoria]}</Texto>
        <Selo
          texto={statusProblemaLabel[p.status]}
          cor={p.status === 'aberto' ? cores.perigo : cores.aviso}
          fundo={p.status === 'aberto' ? cores.perigoClaro : cores.avisoClaro}
        />
      </Linha>
      <Texto suave tamanho={13}>
        {p.papelAutor === 'tutor' ? 'Tutor' : 'Prestador'} {p.autorNome} sobre {p.contraNome} · {dataHora(p.criadoEm)}
      </Texto>
      <Texto>{p.descricao}</Texto>
      <Link onPress={() => router.push(`/pedido/${p.pedidoId}`)}>Ver o pedido</Link>
      <Campo value={resposta} onChangeText={setResposta} multiline maxLength={1000} placeholder="Resposta para quem relatou" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {p.status === 'aberto' && (
          <View style={{ flex: 1 }}>
            <Botao titulo="Em análise" variante="secundario" carregando={salvando} onPress={() => mudar('em_analise')} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Botao titulo="Resolver" carregando={salvando} onPress={() => mudar('resolvido')} />
        </View>
      </View>
    </Cartao>
  );
}
