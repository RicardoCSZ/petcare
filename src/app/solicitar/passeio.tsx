import { useState } from 'react';

import { BannerServico } from '@/components/banner-servico';
import { FormSolicitacao } from '@/components/form-solicitacao';
import { SeletorDuracao } from '@/components/seletor-duracao';
import { Texto } from '@/components/ui';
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
        <>
          <Texto suave>Passeadores avaliados, perto de você, com GPS ao vivo durante o passeio.</Texto>
          <BannerServico tipo="passeio" />
        </>
      }
    />
  );
}
