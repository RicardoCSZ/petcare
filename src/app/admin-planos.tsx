import { Text, View } from 'react-native';

import { Carregando, Cartao, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { PLANOS, watchInteresses } from '@/lib/planos';

/** Admin: quantas pessoas querem cada plano (lista de interesse, antes da cobrança existir). */
export default function AdminPlanos() {
  const { isAdmin } = useAuth();
  const lista = useWatch(watchInteresses, isAdmin ? [] : null);

  if (!isAdmin) return <Tela><Texto suave>Só para a equipe.</Texto></Tela>;
  if (!lista) return <Carregando />;
  const conta = (id: string) => lista.filter((i) => i.plano === id).length;

  return (
    <Tela>
      <Texto suave tamanho={13}>
        {lista.length} pessoa(s) na lista de interesse. Ninguém foi cobrado.
      </Texto>
      {Object.values(PLANOS).map((p) => {
        const total = p.opcoes.reduce((s, o) => s + conta(o.id), 0);
        return (
          <Cartao key={p.nome} style={{ gap: 8 }}>
            <Subtitulo>
              {p.nome} · {total}
            </Subtitulo>
            {p.opcoes.map((o) => (
              <View key={o.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: cores.textoSuave }}>
                  {o.titulo} ({o.preco}
                  {o.por})
                </Text>
                <Text style={{ fontWeight: '800', color: cores.texto }}>{conta(o.id)}</Text>
              </View>
            ))}
          </Cartao>
        );
      })}
    </Tela>
  );
}
