import * as Clipboard from 'expo-clipboard';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { QrCode } from '@/components/qr-code';
import { Botao, Carregando, Cartao, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { brl, dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { reenviarPacote, saldo, txidPacote, vigente, watchMeusPacotes, type Pacote } from '@/lib/pacotes';
import { pixParaPetrilha, watchConfigPagamentos } from '@/lib/pagamentos';

const STATUS: Record<Pacote['status'], { rotulo: string; cor: string }> = {
  informado: { rotulo: 'Confirmando o Pix', cor: '#D97B2B' },
  recusado: { rotulo: 'Pix não encontrado', cor: '#EB5757' },
  pago: { rotulo: 'Ativo', cor: '#1E9E6A' },
  estornado: { rotulo: 'Devolvido', cor: '#828282' },
};

/** Tutor: pacotes de passeio comprados, saldo e validade. */
export default function MeusPacotes() {
  const { user } = useAuth();
  const pacotes = useWatch(watchMeusPacotes, user ? [user.uid] : null);
  const cfg = useWatch(watchConfigPagamentos, []);
  if (!user) return <Redirect href="/" />;
  if (!pacotes || !cfg) return <Carregando />;

  return (
    <Tela>
      <Texto suave tamanho={13}>
        Para usar: peça um passeio ao mesmo prestador, com a mesma duração. Depois do aceite, toque em "Usar pacote" no pedido.
      </Texto>
      {pacotes.length === 0 && (
        <Cartao style={{ gap: 8 }}>
          <Texto>Você ainda não tem pacotes.</Texto>
          <Texto suave tamanho={13}>Abra o perfil de um passeador e escolha um pacote com desconto.</Texto>
          <Botao titulo="Encontrar passeadores" onPress={() => router.push('/solicitar/passeio')} />
        </Cartao>
      )}
      {pacotes.map((p) => (
        <CartaoPacote key={p.id} p={p} codigo={p.status === 'recusado' ? pixParaPetrilha(cfg, p.totalTutor, txidPacote(p.id)) : null} />
      ))}
    </Tela>
  );
}

function CartaoPacote({ p, codigo }: { p: Pacote; codigo: string | null }) {
  const [ocupado, setOcupado] = useState(false);
  const s = STATUS[p.status];
  const venceu = p.status === 'pago' && !!p.validoAte && p.validoAte.toMillis() < Date.now();
  return (
    <Cartao style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Subtitulo>
          {p.quantidade} passeios de {p.duracaoMin} min
        </Subtitulo>
        <Text style={{ color: venceu ? cores.textoSuave : s.cor, fontWeight: '700' }}>{venceu ? 'Vencido' : s.rotulo}</Text>
      </View>
      <Texto>Com {p.prestadorNome}</Texto>
      {p.status === 'pago' && (
        <Text style={{ fontSize: 20, fontWeight: '800', color: vigente(p) ? cores.primaria : cores.textoSuave }}>
          {saldo(p)} de {p.quantidade} disponíveis
        </Text>
      )}
      <Texto suave tamanho={13}>
        Pago {brl(p.totalTutor)}
        {p.validoAte ? ` · válido até ${dataHora(p.validoAte).split(' ')[0]}` : ''}
      </Texto>
      {p.status === 'recusado' && (
        <>
          <Text style={{ color: cores.perigo }}>{p.motivo || 'Não encontramos o Pix.'} Confira e avise de novo.</Text>
          {codigo && (
            <View style={{ alignItems: 'center', gap: 8 }}>
              <QrCode valor={codigo} tamanho={180} />
              <View style={{ alignSelf: 'stretch', gap: 8 }}>
                <Botao
                  titulo="Copiar código Pix"
                  variante="secundario"
                  onPress={async () => {
                    await Clipboard.setStringAsync(codigo);
                    notify('Código copiado', 'Cole no app do banco.');
                  }}
                />
                <Botao
                  titulo="Já paguei"
                  carregando={ocupado}
                  onPress={async () => {
                    setOcupado(true);
                    await reenviarPacote(p.id).catch(() => notify('Erro', 'Tente de novo.'));
                    setOcupado(false);
                  }}
                />
              </View>
            </View>
          )}
        </>
      )}
      {vigente(p) && <Botao titulo="Pedir passeio com este pacote" variante="secundario" onPress={() => router.push('/solicitar/passeio')} />}
    </Cartao>
  );
}
