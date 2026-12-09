import { Text, View } from 'react-native';

import type { Review } from '@/lib/types';

import { Avatar, Estrelas, cores } from './ui';

const dataCurta = (r: Pick<Review, 'criadoEm'>) => r.criadoEm?.toDate().toLocaleDateString('pt-BR') ?? '';

export function ItemAvaliacao({ r }: { r: Pick<Review, 'tutorNome' | 'nota' | 'comentario' | 'criadoEm'> & { resposta?: string } }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 10 }}>
      <Avatar nome={r.tutorNome} tamanho={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontWeight: '700', color: cores.texto }}>{r.tutorNome}</Text>
          <Estrelas nota={r.nota} tamanho={12} />
        </View>
        {r.comentario ? <Text style={{ color: cores.texto, fontSize: 14 }}>{r.comentario}</Text> : null}
        <Text style={{ color: cores.textoSuave, fontSize: 12 }}>{dataCurta(r)}</Text>
        {r.resposta ? (
          <View style={{ marginTop: 6, backgroundColor: cores.fundo, borderRadius: 10, padding: 10, gap: 2 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: cores.textoSuave }}>Resposta da loja</Text>
            <Text style={{ fontSize: 13, color: cores.texto, lineHeight: 18 }}>{r.resposta}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Nota grande + barras de 5 a 1 estrela (tela 14). */
export function ResumoAvaliacoes({ media, reviews }: { media: number; reviews: Pick<Review, 'nota'>[] }) {
  const total = reviews.length;
  return (
    <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: cores.borda, padding: 16 }}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text style={{ fontSize: 44, fontWeight: '800', color: cores.texto }}>{media.toFixed(1).replace('.', ',')}</Text>
        <Estrelas nota={media} />
        <Text style={{ color: cores.textoSuave, fontSize: 12 }}>{total} avaliações</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {[5, 4, 3, 2, 1].map((n) => {
          const qtd = reviews.filter((r) => r.nota === n).length;
          return (
            <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ width: 22, fontSize: 12, color: cores.textoSuave }}>{n}★</Text>
              <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: '#EEF1F0', overflow: 'hidden' }}>
                <View style={{ width: `${total ? (qtd / total) * 100 : 0}%`, height: '100%', backgroundColor: cores.primaria }} />
              </View>
              <Text style={{ width: 24, fontSize: 12, color: cores.textoSuave, textAlign: 'right' }}>{qtd}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
