import { useState } from 'react';

import { BannerServico } from '@/components/banner-servico';
import { FormSolicitacao } from '@/components/form-solicitacao';
import { SeletorDuracao } from '@/components/seletor-duracao';
import { lerModelo } from '@/lib/repetir';

/** Tela 6 — Solicitar passeio. */
export default function SolicitarPasseio() {
  const [duracao, setDuracao] = useState(() => lerModelo('passeio')?.duracaoMin ?? 60);
  return (
    <FormSolicitacao
      tipo="passeio"
      duracaoMin={duracao}
      recorrente
      extra={<SeletorDuracao valor={duracao} onChange={setDuracao} />}
      topo={
        <BannerServico
          tipo="passeio"
          titulo="Passeio"
          descricao="Passeadores avaliados, perto de você, com GPS ao vivo."
          itens={[
            { icone: 'navigate-outline', titulo: 'Trajeto ao vivo no mapa' },
            { icone: 'camera-outline', titulo: 'Fotos do passeio' },
            { icone: 'log-in-outline', titulo: 'Check-in e check-out' },
            { icone: 'shield-checkmark-outline', titulo: 'Passeador verificado' },
          ]}
        />
      }
    />
  );
}
