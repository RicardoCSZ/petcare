import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Chips, Erro, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { brl, dividirValor, TAXA_APP } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import { cadastrarRecebedor, mensagemErro, watchPagamentosAtivos, watchRecebedor } from '@/lib/pagamentos';

/** Prestador: conta bancária para receber pelo app (recebedor no Pagar.me, criado pelo servidor). */
export default function Recebimento() {
  const { user, perfil, loading } = useAuth();
  const ativos = useWatch(watchPagamentosAtivos, []);
  const recebedor = useWatch(watchRecebedor, user ? [user.uid] : null);
  const [editando, setEditando] = useState(false);
  const [banco, setBanco] = useState('');
  const [agencia, setAgencia] = useState('');
  const [agenciaDv, setAgenciaDv] = useState('');
  const [conta, setConta] = useState('');
  const [contaDv, setContaDv] = useState('');
  const [tipoConta, setTipoConta] = useState<'checking' | 'savings'>('checking');
  const [nascimento, setNascimento] = useState('');
  const [renda, setRenda] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (loading || ativos === undefined || recebedor === undefined) return <Carregando />;
  if (!user || perfil?.papel !== 'prestador') return <Redirect href="/" />;

  const exemplo = 10000;
  const { prestador: recebe } = dividirValor(exemplo);

  async function salvar() {
    setErro('');
    if (!/^\d{3}$/.test(banco)) return setErro('Código do banco com 3 números (ex.: 260 Nubank, 341 Itaú, 001 Banco do Brasil).');
    if (!agencia || !conta || !contaDv) return setErro('Preencha agência, conta e dígito.');
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(nascimento)) return setErro('Data de nascimento no formato DD/MM/AAAA.');
    setSalvando(true);
    try {
      await cadastrarRecebedor({
        banco,
        agencia,
        agenciaDv: agenciaDv || undefined,
        conta,
        contaDv,
        tipoConta,
        nascimento,
        rendaMensal: Math.round(Number(renda.replace(/\./g, '').replace(',', '.')) * 100) || 0,
      });
      setEditando(false);
      notify('Conta cadastrada', 'Você já pode aceitar pedidos e receber pelo app.');
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const digitos = (set: (v: string) => void, max: number) => (v: string) => set(v.replace(/\D/g, '').slice(0, max));
  const mascaraData = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 8);
    setNascimento(d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  };

  return (
    <Tela>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 4 }}>
        <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="wallet" size={40} color={cores.primaria} />
        </View>
        <Text style={{ fontSize: 19, fontWeight: '800', color: cores.texto }}>Receber pelo app</Text>
        <Texto suave centro>
          O tutor paga por Pix no app e a sua parte cai direto na sua conta, toda semana. O PetCare fica com {Math.round(TAXA_APP * 100)}%.
        </Texto>
      </View>

      <Cartao style={{ gap: 6 }}>
        <Texto negrito>Exemplo</Texto>
        <Texto suave tamanho={13}>
          Serviço de {brl(exemplo)} → você recebe {brl(recebe)}. As tarifas do Pix são por conta do app.
        </Texto>
      </Cartao>

      {!ativos ? (
        <Cartao style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Ionicons name="time-outline" size={20} color={cores.aviso} />
          <View style={{ flex: 1 }}>
            <Texto tamanho={14}>Os pagamentos pelo app ainda não foram ativados. Por enquanto, o pagamento é combinado com o tutor.</Texto>
          </View>
        </Cartao>
      ) : recebedor && !editando ? (
        <Cartao style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="checkmark-circle" size={22} color={cores.sucesso} />
            <Texto negrito>Conta cadastrada</Texto>
          </View>
          <Texto>
            Banco {recebedor.banco} · {recebedor.tipoConta === 'savings' ? 'Poupança' : 'Corrente'} final {recebedor.contaFinal}
          </Texto>
          <Botao titulo="Trocar conta" variante="secundario" onPress={() => setEditando(true)} />
        </Cartao>
      ) : (
        <Cartao style={{ gap: 12 }}>
          <Texto suave tamanho={13}>
            A conta precisa estar no seu nome e CPF (o mesmo do documento enviado na verificação).
          </Texto>
          <Campo rotulo="Código do banco" value={banco} onChangeText={digitos(setBanco, 3)} keyboardType="number-pad" placeholder="Ex.: 260" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 2 }}>
              <Campo rotulo="Agência" value={agencia} onChangeText={digitos(setAgencia, 5)} keyboardType="number-pad" placeholder="0001" />
            </View>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Dígito" value={agenciaDv} onChangeText={digitos(setAgenciaDv, 1)} keyboardType="number-pad" placeholder="opc." />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 2 }}>
              <Campo rotulo="Conta" value={conta} onChangeText={digitos(setConta, 13)} keyboardType="number-pad" placeholder="12345678" />
            </View>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Dígito" value={contaDv} onChangeText={digitos(setContaDv, 2)} keyboardType="number-pad" placeholder="9" />
            </View>
          </View>
          <Chips
            valor={tipoConta}
            onChange={setTipoConta}
            opcoes={[
              { valor: 'checking', rotulo: 'Conta corrente' },
              { valor: 'savings', rotulo: 'Poupança' },
            ]}
          />
          <Campo rotulo="Data de nascimento" value={nascimento} onChangeText={mascaraData} keyboardType="number-pad" placeholder="DD/MM/AAAA" />
          <Campo rotulo="Renda mensal aproximada (R$)" value={renda} onChangeText={setRenda} keyboardType="decimal-pad" placeholder="Ex.: 2500" />
          <Erro>{erro}</Erro>
          <Botao titulo="Salvar conta" carregando={salvando} onPress={salvar} />
          {recebedor ? <Botao titulo="Cancelar" variante="claro" onPress={() => setEditando(false)} /> : null}
        </Cartao>
      )}

      <Botao titulo="Voltar" variante="claro" onPress={() => router.back()} />
    </Tela>
  );
}
