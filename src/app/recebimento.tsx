import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Erro, Select, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { COMISSAO_PRESTADOR, pct } from '@/lib/comissao';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import {
  erroFuncao,
  salvarChavePrestador,
  salvarRecebedor,
  watchConfigPagamentos,
  watchPagamentosAtivos,
  watchRecebedor,
  type DadosRecebedor,
  type Recebedor,
} from '@/lib/pagamentos';
import { TIPOS_CHAVE, normalizarChave, type TipoChave } from '@/lib/pix';

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const so = (t: string, n: number) => t.replace(/\D/g, '').slice(0, n);

function mascaraData(t: string) {
  const d = so(t, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function dataValida(t: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (!m) return false;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(a, mes - 1, d);
  const idade = (Date.now() - dt.getTime()) / (365.25 * 86_400_000);
  return dt.getDate() === d && dt.getMonth() === mes - 1 && idade >= 18 && idade < 110;
}

/**
 * Prestador: conta bancária para receber pelo app. Cria o recebedor no Pagar.me (functions/src/pagamentos.ts),
 * que repassa a parte dele de cada Pix. Nome, CPF (do documento aprovado), telefone e endereço vêm do cadastro.
 */
export default function Recebimento() {
  const cfg = useWatch(watchConfigPagamentos, []);
  if (!cfg) return <Carregando />;
  // Pix manual (padrão): o Petrilha recebe e repassa por Pix para a chave do prestador.
  return cfg.modo === 'pagarme' ? <ContaPagarme /> : <ChavePix />;
}

/** Modo manual: chave Pix do prestador para os repasses. */
function ChavePix() {
  const { user, perfil, loading } = useAuth();
  const recebedor = useWatch(watchRecebedor, user ? [user.uid] : null);
  if (loading || recebedor === undefined) return <Carregando />;
  if (!user || perfil?.papel !== 'prestador') return <Redirect href="/" />;
  return <FormChavePix uid={user.uid} nome={perfil.nome} atual={recebedor} />;
}

function FormChavePix({ uid, nome, atual }: { uid: string; nome: string; atual: Recebedor | null }) {
  const [editando, setEditando] = useState(!atual?.chavePix);
  const [tipo, setTipo] = useState<TipoChave>(atual?.tipoChave ?? 'cpf');
  const [chave, setChave] = useState(atual?.chavePix ?? '');
  const [titular, setTitular] = useState(atual?.titular ?? nome);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    const normal = normalizarChave(tipo, chave);
    if (!normal) return setErro('Chave inválida para o tipo escolhido.');
    if (titular.trim().length < 3) return setErro('Informe o nome do titular da conta.');
    setSalvando(true);
    try {
      await salvarChavePrestador(uid, tipo, normal, titular);
      setEditando(false);
      notify('Chave salva', 'Os repasses dos seus serviços vão para esta chave.');
    } catch {
      setErro('Não foi possível salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <Cartao style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="wallet-outline" size={22} color={cores.primaria} />
          <Texto negrito>Como você recebe</Texto>
        </View>
        <Texto suave tamanho={13}>
          O tutor paga por Pix pelo app. Depois que você conclui o serviço, o Petrilha envia a sua parte (o preço do serviço menos{' '}
          {pct(COMISSAO_PRESTADOR)} de comissão) por Pix para a chave abaixo.
        </Texto>
      </Cartao>

      {atual?.chavePix && !editando ? (
        <Cartao style={{ gap: 6, borderColor: cores.sucesso, borderWidth: 1.5 }}>
          <Texto negrito>Chave Pix cadastrada</Texto>
          <Texto>
            {TIPOS_CHAVE.find((t) => t.valor === atual.tipoChave)?.rotulo ?? 'Chave'}: {atual.chavePix}
          </Texto>
          <Texto suave tamanho={13}>Titular: {atual.titular}</Texto>
          <Botao titulo="Trocar chave" variante="secundario" onPress={() => setEditando(true)} />
        </Cartao>
      ) : (
        <>
          <Subtitulo>Sua chave Pix</Subtitulo>
          <Select rotulo="Tipo de chave" valor={tipo} opcoes={TIPOS_CHAVE} onChange={setTipo} />
          <Campo
            rotulo="Chave"
            value={chave}
            onChangeText={setChave}
            autoCapitalize="none"
            keyboardType={tipo === 'email' ? 'email-address' : tipo === 'aleatoria' ? 'default' : 'phone-pad'}
            placeholder={{ cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', email: 'voce@email.com', telefone: '(44) 99999-9999', aleatoria: 'xxxxxxxx-xxxx-...' }[tipo]}
          />
          <Campo rotulo="Nome do titular da conta" value={titular} onChangeText={setTitular} maxLength={80} />
          <Texto suave tamanho={12}>Use uma chave no seu nome. Repasse para conta de outra pessoa pode ser recusado.</Texto>
          <Erro>{erro}</Erro>
          <Botao titulo="Salvar chave" carregando={salvando} onPress={salvar} />
          {atual?.chavePix && <Botao titulo="Cancelar" variante="claro" onPress={() => setEditando(false)} />}
        </>
      )}
    </Tela>
  );
}

/** Modo Pagar.me: dados exigidos e conta bancária (recebedor criado pelo servidor). */
function ContaPagarme() {
  const { user, perfil, contato, loading } = useAuth();
  const ativos = useWatch(watchPagamentosAtivos, []);
  const recebedor = useWatch(watchRecebedor, user ? [user.uid] : null);
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState<DadosRecebedor>({
    nascimento: '',
    nomeMae: '',
    profissao: 'Cuidador de animais',
    rendaMensal: 0,
    uf: perfil?.uf ?? '',
    bairro: perfil?.bairro ?? '',
    cidade: perfil?.cidade ?? '',
    banco: '',
    agencia: '',
    agenciaDigito: '',
    conta: '',
    contaDigito: '',
    tipoConta: 'checking',
  });
  const [renda, setRenda] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const muda = (campo: keyof DadosRecebedor) => (v: string) => setF((x) => ({ ...x, [campo]: v }));

  if (loading || recebedor === undefined) return <Carregando />;
  if (!user || perfil?.papel !== 'prestador') return <Redirect href="/" />;

  const faltaCadastro = !contato?.telefone || !contato?.cep || !contato?.rua || !contato?.numero;

  async function salvar() {
    setErro('');
    if (faltaCadastro) return setErro('Complete telefone e endereço (CEP, rua e número) em Meus dados.');
    if (!dataValida(f.nascimento)) return setErro('Data de nascimento inválida (você precisa ter 18 anos ou mais).');
    if (f.nomeMae.trim().split(' ').length < 2) return setErro('Informe o nome completo da sua mãe.');
    if (f.profissao.trim().length < 3) return setErro('Informe sua profissão.');
    const rendaN = Math.round(Number(renda.replace(/\./g, '').replace(',', '.')));
    if (!Number.isFinite(rendaN) || rendaN <= 0) return setErro('Informe sua renda mensal aproximada.');
    if (!UFS.includes(f.uf)) return setErro('Escolha o estado (UF).');
    if (f.cidade.trim().length < 2 || f.bairro.trim().length < 2) return setErro('Informe cidade e bairro.');
    if (f.banco.length !== 3) return setErro('Código do banco com 3 dígitos (ex.: 001, 260, 341).');
    if (f.agencia.length < 3) return setErro('Agência inválida.');
    if (f.conta.length < 3 || !f.contaDigito) return setErro('Conta e dígito obrigatórios.');
    setSalvando(true);
    try {
      await salvarRecebedor({ ...f, rendaMensal: rendaN, nomeMae: f.nomeMae.trim(), profissao: f.profissao.trim(), cidade: f.cidade.trim(), bairro: f.bairro.trim() });
      setEditando(false);
      notify('Conta salva', 'Você já pode aceitar pedidos pagos pelo app.');
    } catch (e) {
      setErro(erroFuncao(e, 'Não foi possível salvar a conta. Confira os dados e tente de novo.'));
    } finally {
      setSalvando(false);
    }
  }

  const mostraForm = editando || !recebedor;

  return (
    <Tela>
      <Cartao style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="wallet-outline" size={22} color={cores.primaria} />
          <Texto negrito>Como você recebe</Texto>
        </View>
        <Texto suave tamanho={13}>
          O tutor paga por Pix pelo app. A sua parte (o preço do serviço menos {pct(COMISSAO_PRESTADOR)} de comissão do Petrilha) vai direto para a
          conta abaixo, pelo Pagar.me.
        </Texto>
        {ativos === false && <Texto suave tamanho={13}>O pagamento pelo app ainda não está ligado. Você pode cadastrar a conta desde já.</Texto>}
      </Cartao>

      {recebedor && !editando && (
        <Cartao style={{ gap: 6, borderColor: perfil.recebimentoOk ? cores.sucesso : cores.aviso, borderWidth: 1.5 }}>
          <Texto negrito>{perfil.recebimentoOk ? 'Conta cadastrada' : 'Conta em análise'}</Texto>
          <Texto>
            Banco {recebedor.banco} · conta final {recebedor.finalConta}
          </Texto>
          <Botao titulo="Trocar conta" variante="secundario" onPress={() => setEditando(true)} />
        </Cartao>
      )}

      {mostraForm && (
        <>
          {faltaCadastro && (
            <Text style={{ color: cores.perigo }}>Antes, complete telefone e endereço em Meus dados: o Pagar.me exige esses dados.</Text>
          )}
          <Subtitulo>Seus dados</Subtitulo>
          <Texto suave tamanho={13}>
            {perfil.nome} · CPF do documento aprovado na verificação. Dados exigidos pelo Banco Central para receber pagamentos.
          </Texto>
          <Campo rotulo="Data de nascimento" value={f.nascimento} onChangeText={(t) => muda('nascimento')(mascaraData(t))} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
          <Campo rotulo="Nome completo da mãe" value={f.nomeMae} onChangeText={muda('nomeMae')} maxLength={80} />
          <Campo rotulo="Profissão" value={f.profissao} onChangeText={muda('profissao')} maxLength={60} />
          <Campo rotulo="Renda mensal aproximada (R$)" value={renda} onChangeText={(t) => setRenda(t.replace(/[^\d.,]/g, ''))} keyboardType="decimal-pad" placeholder="2.500" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Cidade" value={f.cidade} onChangeText={muda('cidade')} maxLength={60} />
            </View>
            <View style={{ width: 110 }}>
              <Select rotulo="UF" valor={f.uf || undefined} opcoes={UFS.map((u) => ({ valor: u, rotulo: u }))} onChange={muda('uf')} />
            </View>
          </View>
          <Campo rotulo="Bairro" value={f.bairro} onChangeText={muda('bairro')} maxLength={60} />

          <Subtitulo>Conta bancária (no seu CPF)</Subtitulo>
          <Campo rotulo="Código do banco" value={f.banco} onChangeText={(t) => muda('banco')(so(t, 3))} keyboardType="number-pad" placeholder="Ex.: 260 (Nubank), 001, 341" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Agência" value={f.agencia} onChangeText={(t) => muda('agencia')(so(t, 5))} keyboardType="number-pad" />
            </View>
            <View style={{ width: 90 }}>
              <Campo rotulo="Dígito" value={f.agenciaDigito} onChangeText={(t) => muda('agenciaDigito')(so(t, 1))} keyboardType="number-pad" placeholder="opc." />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Conta" value={f.conta} onChangeText={(t) => muda('conta')(so(t, 13))} keyboardType="number-pad" />
            </View>
            <View style={{ width: 90 }}>
              <Campo rotulo="Dígito" value={f.contaDigito} onChangeText={(t) => muda('contaDigito')(so(t, 2))} keyboardType="number-pad" />
            </View>
          </View>
          <Select
            rotulo="Tipo de conta"
            valor={f.tipoConta}
            opcoes={[
              { valor: 'checking', rotulo: 'Conta corrente' },
              { valor: 'savings', rotulo: 'Conta poupança' },
            ]}
            onChange={(v) => setF((x) => ({ ...x, tipoConta: v }))}
          />
          <Erro>{erro}</Erro>
          <Botao titulo="Salvar conta" carregando={salvando} onPress={salvar} />
          {editando && <Botao titulo="Cancelar" variante="claro" onPress={() => setEditando(false)} />}
        </>
      )}
    </Tela>
  );
}
