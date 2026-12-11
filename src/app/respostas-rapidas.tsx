import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Botao, Carregando, Cartao, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { MARCADORES, MAX_RESPOSTAS, MAX_TAMANHO, padraoDo, preencher, salvarRespostas, watchRespostas } from '@/lib/respostas';

/** Editor das respostas rápidas do chat: escrever, reordenar, apagar e voltar às padrão. */
export default function RespostasRapidas() {
  const { user, perfil } = useAuth();
  const salvas = useWatch(watchRespostas, user ? [user.uid] : null);
  // Rascunho local: só vai para o banco em "Salvar". null = ainda igual ao salvo.
  const [rascunho, setRascunho] = useState<string[] | null>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (salvas === undefined || !user) return <Carregando />;
  const itens = rascunho ?? salvas ?? padraoDo(perfil?.papel);
  const mudou = rascunho !== null;

  const mudar = (fn: (l: string[]) => string[]) => setRascunho(fn([...itens]));
  const trocar = (i: number, j: number) =>
    mudar((l) => {
      [l[i], l[j]] = [l[j], l[i]];
      return l;
    });

  function inserirMarcador(chave: string) {
    const i = foco ?? itens.length - 1;
    if (i < 0) return;
    mudar((l) => {
      l[i] = `${l[i]}${l[i].endsWith(' ') || !l[i] ? '' : ' '}${chave}`.slice(0, MAX_TAMANHO);
      return l;
    });
  }

  async function salvar() {
    setSalvando(true);
    try {
      await salvarRespostas(user!.uid, itens);
      setRascunho(null);
      notify('Salvo', 'Suas respostas aparecem no chat quando o campo de mensagem está vazio.');
    } catch {
      notify('Erro', 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function restaurar() {
    if (!(await confirm('Voltar às padrão', 'Trocar suas respostas pelas sugestões do Petrilha?', 'Trocar'))) return;
    setRascunho(padraoDo(perfil?.papel));
  }

  return (
    <Tela
      rodape={
        <>
          <Botao titulo="Salvar" desabilitado={!mudou} carregando={salvando} onPress={salvar} />
          {mudou && <Botao titulo="Descartar mudanças" variante="claro" onPress={() => setRascunho(null)} />}
        </>
      }>
      <Texto suave tamanho={13}>
        Aparecem acima do campo de mensagem no chat. Toque num marcador para usar os dados da conversa:
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MARCADORES.map((m) => (
          <Pressable
            key={m.chave}
            onPress={() => inserirMarcador(m.chave)}
            accessibilityLabel={`Inserir ${m.rotulo}`}
            style={{ backgroundColor: cores.primariaClara, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: 13 }}>
              {m.chave} <Text style={{ fontWeight: '400', color: cores.textoSuave }}>{m.rotulo}</Text>
            </Text>
          </Pressable>
        ))}
      </View>

      {itens.map((r, i) => (
        <Cartao key={i} style={{ gap: 6, borderColor: foco === i ? cores.primaria : cores.borda }}>
          <TextInput
            value={r}
            onChangeText={(t) =>
              mudar((l) => {
                l[i] = t;
                return l;
              })
            }
            onFocus={() => setFoco(i)}
            multiline
            maxLength={MAX_TAMANHO}
            placeholder="Escreva a resposta"
            placeholderTextColor={cores.textoSuave}
            style={{ fontSize: 15, color: cores.texto, minHeight: 40, textAlignVertical: 'top' }}
          />
          {r.includes('{') && (
            <Text style={{ fontSize: 12, color: cores.textoSuave }}>
              Exemplo: {preencher(r, { nome: 'Ana', pet: 'Thor', data: 'sábado, 14/11', horario: '09:00' })}
            </Text>
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 16 }}>
            <Icone nome="arrow-up" rotulo="Subir" desativado={i === 0} onPress={() => trocar(i, i - 1)} />
            <Icone nome="arrow-down" rotulo="Descer" desativado={i === itens.length - 1} onPress={() => trocar(i, i + 1)} />
            <Icone nome="trash-outline" rotulo="Apagar" cor={cores.perigo} onPress={() => mudar((l) => l.filter((_, j) => j !== i))} />
          </View>
        </Cartao>
      ))}

      {itens.length < MAX_RESPOSTAS ? (
        <Pressable
          onPress={() => {
            mudar((l) => [...l, '']);
            setFoco(itens.length);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: raio.g, padding: 14 }}>
          <Ionicons name="add" size={20} color={cores.primaria} />
          <Text style={{ color: cores.primaria, fontWeight: '700' }}>Nova resposta</Text>
        </Pressable>
      ) : (
        <Texto suave centro tamanho={13}>
          Limite de {MAX_RESPOSTAS} respostas.
        </Texto>
      )}

      <Text onPress={restaurar} style={{ color: cores.textoSuave, textAlign: 'center', fontWeight: '600' }}>
        Voltar às respostas padrão
      </Text>
    </Tela>
  );
}

function Icone({ nome, rotulo, onPress, desativado, cor = cores.textoSuave }: { nome: 'arrow-up' | 'arrow-down' | 'trash-outline'; rotulo: string; onPress: () => void; desativado?: boolean; cor?: string }) {
  return (
    <Pressable onPress={onPress} disabled={desativado} accessibilityLabel={rotulo} hitSlop={8} style={{ opacity: desativado ? 0.3 : 1 }}>
      <Ionicons name={nome} size={20} color={cor} />
    </Pressable>
  );
}
