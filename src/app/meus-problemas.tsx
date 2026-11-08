import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Carregando, Cartao, Selo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { URGENTES, categoriaLabel, protocolo, statusProblemaLabel, watchMeusProblemas, type Problema, type StatusProblema } from '@/lib/problemas';

const VISUAL_STATUS: Record<StatusProblema, { cor: string; fundo: string; icone: 'mail-outline' | 'hourglass-outline' | 'checkmark-circle' }> = {
  aberto: { cor: cores.textoSuave, fundo: cores.fundo, icone: 'mail-outline' },
  em_analise: { cor: cores.aviso, fundo: cores.avisoClaro, icone: 'hourglass-outline' },
  resolvido: { cor: cores.sucesso, fundo: '#E6F4EE', icone: 'checkmark-circle' },
};

const FILTROS = [
  { chave: 'andamento', rotulo: 'Em andamento' },
  { chave: 'resolvidos', rotulo: 'Resolvidos' },
] as const;

const data = (t?: { toDate: () => Date }) => t?.toDate().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) ?? '';

/** Minhas denúncias: os problemas que relatei nos pedidos, com protocolo, situação e resposta da equipe. */
export default function MeusProblemas() {
  const { user } = useAuth();
  const lista = useWatch(watchMeusProblemas, user ? [user.uid] : null);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]['chave']>('andamento');

  if (!lista) return <Carregando />;
  const andamento = lista.filter((p) => p.status !== 'resolvido');
  const resolvidos = lista.filter((p) => p.status === 'resolvido');
  // Sem nada em andamento, abre direto nos resolvidos.
  const atual = filtro === 'andamento' && andamento.length === 0 && resolvidos.length ? 'resolvidos' : filtro;
  const visiveis = atual === 'andamento' ? andamento : resolvidos;

  return (
    <Tela>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {FILTROS.map((f) => {
          const ativo = f.chave === atual;
          const n = f.chave === 'andamento' ? andamento.length : resolvidos.length;
          return (
            <Pressable
              key={f.chave}
              onPress={() => setFiltro(f.chave)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 9,
                borderRadius: 999,
                borderWidth: 1.5,
                borderColor: ativo ? cores.primaria : cores.borda,
                backgroundColor: ativo ? cores.primariaClara : '#fff',
              }}>
              <Text style={{ fontWeight: '700', color: ativo ? cores.primaria : cores.texto }}>
                {f.rotulo} ({n})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {visiveis.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 32 }}>
          <Ionicons name="flag-outline" size={40} color={cores.textoSuave} />
          <Texto suave centro>
            {lista.length === 0
              ? 'Você não relatou nenhum problema. Se algo der errado num serviço, use "Relatar um problema" na tela do pedido.'
              : atual === 'andamento'
                ? 'Nenhum relato em andamento.'
                : 'Nenhum relato resolvido ainda.'}
          </Texto>
        </View>
      ) : (
        visiveis.map((p) => <CartaoRelato key={p.id} p={p} />)
      )}

      <Texto suave centro tamanho={12}>
        A equipe responde por aqui e avisa por notificação. Para falar sobre um relato no suporte, cite o protocolo.
      </Texto>
    </Tela>
  );
}

function CartaoRelato({ p }: { p: Problema }) {
  const v = VISUAL_STATUS[p.status];
  const urgente = URGENTES.includes(p.categoria);
  return (
    <Cartao onPress={() => router.push(`/pedido/${p.pedidoId}`)} style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={urgente ? 'alert-circle' : 'flag'} size={18} color={cores.perigo} />
        <Text style={{ flex: 1, fontWeight: '800', color: cores.texto }}>{categoriaLabel[p.categoria]}</Text>
        <Selo texto={statusProblemaLabel[p.status]} cor={v.cor} fundo={v.fundo} icone={v.icone} />
      </View>
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>
        Protocolo {protocolo(p)} · relatado em {data(p.criadoEm)} · sobre {p.contraNome.split(' ')[0]}
      </Text>
      <Text numberOfLines={3} style={{ color: cores.texto, lineHeight: 20 }}>
        {p.descricao}
      </Text>
      {p.resposta ? (
        <View style={{ backgroundColor: cores.primariaClara, borderRadius: 12, padding: 10, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: cores.primaria }}>
            Resposta da equipe{p.analisadoEm ? ` · ${data(p.analisadoEm)}` : ''}
          </Text>
          <Text style={{ color: cores.texto, lineHeight: 20 }}>{p.resposta}</Text>
        </View>
      ) : (
        <Text style={{ fontSize: 13, color: cores.textoSuave }}>Aguardando a análise da equipe.</Text>
      )}
    </Cartao>
  );
}
