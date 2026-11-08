import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Botao, Carregando, Cartao, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { entrarNaLista, planoDoPapel, sairDaLista, watchMeuInteresse, type IdPlano } from '@/lib/planos';

/** PetCare Pro (prestador) ou Plus (tutor): benefícios, preços e a lista de interesse (sem cobrança ainda). */
export default function Planos() {
  const { user, perfil } = useAuth();
  const interesse = useWatch(watchMeuInteresse, user ? [user.uid] : null);
  const info = planoDoPapel(perfil?.papel);
  const [escolha, setEscolha] = useState<IdPlano | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (!user || interesse === undefined) return <Carregando />;
  if (!info) {
    return (
      <Tela>
        <Texto suave>Os planos são para tutores e prestadores.</Texto>
      </Tela>
    );
  }
  const plano = escolha ?? interesse?.plano ?? info.opcoes[0].id;
  const opcao = info.opcoes.find((o) => o.id === plano) ?? info.opcoes[0];
  const naLista = !!interesse && interesse.plano === opcao.id;

  async function entrar() {
    setSalvando(true);
    try {
      await entrarNaLista(user!.uid, opcao.id);
      setEscolha(null);
      notify(
        'Você está na lista ✅',
        `Guardamos seu interesse no ${info!.nome} ${opcao.titulo.toLowerCase()} (${opcao.preco}${opcao.por}). Nada é cobrado agora: avisamos quando o plano abrir, e o 1º mês sai grátis para quem está na lista.`,
      );
    } catch {
      notify('Erro', 'Não foi possível salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  async function sair() {
    if (!(await confirm('Sair da lista', `Tirar seu interesse no ${info!.nome}?`, 'Sair'))) return;
    await sairDaLista(user!.uid).catch(() => notify('Erro', 'Não foi possível sair da lista.'));
  }

  return (
    <Tela
      rodape={
        naLista ? (
          <Botao titulo="Sair da lista" variante="claro" onPress={sair} />
        ) : (
          <Botao
            titulo={`${interesse ? 'Trocar para' : 'Quero o'} ${info.nome.replace('PetCare ', '')} ${opcao.titulo.toLowerCase()} · ${opcao.preco}${opcao.por}`}
            icone={<Ionicons name="ribbon" size={18} color="#fff" />}
            carregando={salvando}
            onPress={entrar}
          />
        )
      }>
      <View style={{ backgroundColor: info.fundo, borderRadius: 20, padding: 18, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="ribbon" size={24} color={info.cor} />
          <Text style={{ fontSize: 24, fontWeight: '800', color: info.cor }}>{info.nome}</Text>
        </View>
        <Text style={{ fontSize: 15, color: cores.texto, lineHeight: 21 }}>{info.chamada}</Text>
        <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: info.cor }}>EM BREVE · LISTA DE INTERESSE ABERTA</Text>
        </View>
      </View>

      <Cartao style={{ gap: 12 }}>
        <Subtitulo>O que vem no plano</Subtitulo>
        {info.beneficios.map((b) => (
          <View key={b.titulo} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: info.fundo, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={b.icone as keyof typeof Ionicons.glyphMap} size={18} color={info.cor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: cores.texto }}>{b.titulo}</Text>
              <Text style={{ color: cores.textoSuave, lineHeight: 19 }}>{b.texto}</Text>
            </View>
          </View>
        ))}
      </Cartao>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {info.opcoes.map((o) => {
          const ativo = o.id === opcao.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => setEscolha(o.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: ativo }}
              style={{
                flex: 1,
                backgroundColor: ativo ? info.fundo : '#fff',
                borderRadius: 16,
                borderWidth: 2,
                borderColor: ativo ? info.cor : cores.borda,
                padding: 14,
                gap: 4,
              }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', color: cores.texto }}>{o.titulo}</Text>
                {o.etiqueta && (
                  <View style={{ backgroundColor: info.cor, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{o.etiqueta}</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>
                {o.preco}
                <Text style={{ fontSize: 13, fontWeight: '400', color: cores.textoSuave }}>{o.por}</Text>
              </Text>
              <Text style={{ fontSize: 12, color: cores.textoSuave }}>{o.nota}</Text>
            </Pressable>
          );
        })}
      </View>

      {interesse && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E6F4EE', borderRadius: 12, padding: 12 }}>
          <Ionicons name="checkmark-circle" size={20} color={cores.sucesso} />
          <Text style={{ flex: 1, color: cores.texto }}>
            Você está na lista do plano {info.opcoes.find((o) => o.id === interesse.plano)?.titulo.toLowerCase()}. Nada é cobrado agora.
          </Text>
        </View>
      )}

      <Texto suave centro tamanho={12}>
        A assinatura ainda não está aberta. Tudo o que é grátis hoje continua grátis. Preços de lançamento, que podem mudar antes da abertura.
      </Texto>
    </Tela>
  );
}
