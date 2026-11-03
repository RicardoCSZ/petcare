import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { FotoAjustada } from '@/components/foto-ajustavel';
import { Botao, Campo, Carregando, Linha, Tela, Texto, cores, raio } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { brl, dataHora, servicoPetShopLabel } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { SERVICOS_LOJA, analisarLoja, formatarCnpj, watchLojasPendentes } from '@/lib/lojas';
import { notify } from '@/lib/notify';
import type { PetShop } from '@/lib/types';

/** Admin: pet shops cadastrados pelos donos, aguardando aprovação. */
export default function AdminLojas() {
  const { isAdmin, loading } = useAuth();
  const pendentes = useWatch(watchLojasPendentes, isAdmin ? [] : null);

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!pendentes) return <Carregando />;

  return (
    <Tela>
      <Texto suave>{pendentes.length ? `${pendentes.length} loja(s) aguardando análise.` : 'Nenhuma loja aguardando. 🎉'}</Texto>
      {pendentes.map((l) => (
        <CartaoLoja key={l.id} loja={l} />
      ))}
    </Tela>
  );
}

function CartaoLoja({ loja }: { loja: PetShop }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function decidir(aprovar: boolean) {
    if (!aprovar && !motivo.trim()) return notify('Informe o motivo', 'O dono da loja verá o motivo para corrigir.');
    setOcupado(true);
    try {
      await analisarLoja(loja, aprovar, motivo);
    } catch {
      notify('Erro', 'Não foi possível salvar a análise.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {loja.foto ? (
          <View style={{ width: 44, height: 44, borderRadius: 12, overflow: 'hidden' }} accessibilityLabel={`Foto de ${loja.nome}`}>
            <FotoAjustada uri={loja.foto} ajuste={loja.fotoAjuste} />
          </View>
        ) : (
          <Ionicons name="storefront" size={24} color={cores.azul} />
        )}
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: cores.texto }}>{loja.nome}</Text>
      </View>
      <Texto tamanho={14}>{loja.endereco}</Texto>
      <Texto suave tamanho={13}>
        {loja.cnpj ? `CNPJ ${formatarCnpj(loja.cnpj)} · ` : 'Sem CNPJ · '}
        {loja.telefone || 'sem telefone'}
        {loja.criadoEm ? ` · enviado ${dataHora(loja.criadoEm)}` : ''}
      </Texto>
      {loja.horario ? <Texto suave tamanho={13}>Horário: {loja.horario}</Texto> : null}
      {loja.descricao ? <Texto tamanho={13}>{loja.descricao}</Texto> : null}
      <Texto suave tamanho={13}>
        {SERVICOS_LOJA.filter((s) => loja.servicos[s] != null)
          .map((s) => `${servicoPetShopLabel[s].titulo} ${brl(loja.servicos[s]!)}`)
          .join(' · ')}
      </Texto>
      <Campo rotulo="Motivo (se recusar)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: endereço incompleto" />
      <Linha>
        <View style={{ flex: 1 }}>
          <Botao titulo="Recusar" variante="perigo" carregando={ocupado} onPress={() => decidir(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao titulo="Aprovar" carregando={ocupado} onPress={() => decidir(true)} />
        </View>
      </Linha>
    </View>
  );
}
