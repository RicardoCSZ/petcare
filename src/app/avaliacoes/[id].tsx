import { useLocalSearchParams } from 'expo-router';

import { ItemAvaliacao, ResumoAvaliacoes } from '@/components/lista-avaliacoes';
import { Carregando, Cartao, Tela, Texto } from '@/components/ui';
import { watchPerfil, watchReviews } from '@/lib/api';
import { useWatch } from '@/lib/hooks';

/** Tela 14 — Avaliações de um prestador. */
export default function Avaliacoes() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useWatch(watchPerfil, [id]);
  const reviews = useWatch(watchReviews, [id]);
  if (p === undefined || !reviews) return <Carregando />;

  return (
    <Tela>
      <ResumoAvaliacoes media={p?.avaliacao ?? 0} reviews={reviews} />
      {reviews.length === 0 ? (
        <Texto suave centro>
          Ainda sem avaliações.
        </Texto>
      ) : (
        <Cartao style={{ gap: 0, paddingVertical: 6 }}>
          {reviews.map((r) => (
            <ItemAvaliacao key={r.id} r={r} />
          ))}
        </Cartao>
      )}
    </Tela>
  );
}
