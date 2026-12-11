import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { brl } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { DURACOES_PACOTE, OPCOES_PACOTE, VALIDADE_DIAS, calcularPacote, comprarPacote, novoIdPacote, precoPasseio, txidPacote } from '@/lib/pacotes';
import { centavosDe, pixParaPetrilha, watchConfigPagamentos } from '@/lib/pagamentos';
import type { Perfil } from '@/lib/types';

import { QrCode } from './qr-code';
import { Botao, Chips, Texto, cores } from './ui';

/** No perfil do prestador: o tutor monta e paga um pacote de passeios com desconto (Pix manual). */
export function ComprarPacote({ prestador }: { prestador: Perfil }) {
  const { user, perfil } = useAuth();
  const cfg = useWatch(watchConfigPagamentos, []);
  const duracoes = DURACOES_PACOTE.filter((d) => precoPasseio(prestador, d));
  const [duracao, setDuracao] = useState<number>(duracoes.includes(60) ? 60 : (duracoes[0] ?? 60));
  const [qtd, setQtd] = useState(8);
  // id do pacote já reservado: os centavos de identificação saem dele (o mesmo valor no QR e no aviso).
  const [idPk, setIdPk] = useState(() => novoIdPacote());
  const [pix, setPix] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!cfg?.ativo || cfg.modo !== 'manual' || !cfg.chavePix || !duracoes.length || !user || !perfil) return null;

  const unit = precoPasseio(prestador, duracao)!;
  const v = calcularPacote(unit, qtd, centavosDe(idPk, 'pacote'));
  const codigo = pix ? pixParaPetrilha(cfg, v.totalTutor, txidPacote(idPk)) : null;

  async function jaPaguei() {
    if (!(await confirm('Já pagou?', `Confirme que você enviou o Pix de ${brl(v.totalTutor)}. Vamos conferir e liberar o pacote.`, 'Já paguei'))) return;
    setOcupado(true);
    try {
      await comprarPacote(idPk, { uid: user!.uid, nome: perfil!.nome }, prestador, duracao, qtd, cfg!);
      setPix(false);
      setIdPk(novoIdPacote());
      notify('Pacote em conferência', 'Avisamos assim que o Pix for confirmado. Acompanhe em Perfil › Meus pacotes.');
      router.push('/pacotes');
    } catch {
      notify('Erro', 'Não foi possível registrar o pacote. Os preços podem ter mudado; tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Texto suave tamanho={13}>
        Pague vários passeios de uma vez com desconto. Cada passeio que você pedir a {prestador.nome.split(' ')[0]} usa um crédito. Validade de {VALIDADE_DIAS} dias.
      </Texto>
      {duracoes.length > 1 && (
        <Chips opcoes={duracoes.map((d) => ({ valor: String(d), rotulo: `${d} min` }))} valor={String(duracao)} onChange={(d) => { setDuracao(Number(d)); setPix(false); }} />
      )}
      <Chips
        opcoes={OPCOES_PACOTE.map((o) => ({ valor: String(o.quantidade), rotulo: `${o.quantidade} passeios · −${Math.round(o.desconto * 100)}%` }))}
        valor={String(qtd)}
        onChange={(q) => { setQtd(Number(q)); setPix(false); }}
      />
      <View style={{ gap: 4 }}>
        <Linha rotulo={`${qtd} × ${brl(unit)}`} valor={brl(v.bruto)} riscado />
        <Linha rotulo={`Desconto (${Math.round(v.desconto * 100)}%)`} valor={`− ${brl(v.descontoValor)}`} cor={cores.sucesso} />
        <Linha rotulo="Taxa de serviço Petrilha" valor={brl(v.taxaTutor)} />
        <Linha rotulo="Centavos de identificação do Pix" valor={brl(v.centavos)} />
        <Linha rotulo="Total" valor={brl(v.totalTutor)} forte />
        <Texto suave tamanho={12}>Sai por {brl(Math.round(v.totalTutor / qtd))} cada passeio.</Texto>
      </View>

      {!pix ? (
        <Botao titulo={`Comprar ${qtd} passeios`} onPress={() => setPix(true)} />
      ) : codigo ? (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <QrCode valor={codigo} />
          <Texto suave tamanho={13} centro>
            Pague {brl(v.totalTutor)} no app do banco (QR Code ou Pix Copia e Cola) e depois toque em "Já paguei".
          </Texto>
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            <Botao
              titulo="Copiar código Pix"
              variante="secundario"
              onPress={async () => {
                await Clipboard.setStringAsync(codigo);
                notify('Código copiado', 'Cole no app do seu banco, em Pix › Pix Copia e Cola.');
              }}
            />
            <Botao titulo="Já paguei" carregando={ocupado} onPress={jaPaguei} />
            <Botao titulo="Cancelar" variante="claro" onPress={() => setPix(false)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Linha({ rotulo, valor, forte, cor, riscado }: { rotulo: string; valor: string; forte?: boolean; cor?: string; riscado?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ color: forte ? cores.texto : cores.textoSuave, fontWeight: forte ? '800' : '400' }}>{rotulo}</Text>
      <Text style={{ color: cor ?? cores.texto, fontWeight: forte ? '800' : '600', textDecorationLine: riscado ? 'line-through' : 'none' }}>{valor}</Text>
    </View>
  );
}
