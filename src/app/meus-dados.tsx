import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Botao, Campo, Carregando, ChipsMulti, Erro, Rotulo, Subtitulo, Tela, Texto } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { salvarPerfil } from '@/lib/api';
import { chavePrecoLabel, chavesDoServico, mascaraTelefone, parseReais, servicoLabel } from '@/lib/format';
import { CamposEndereco } from '@/components/campos-endereco';
import { SeletorFoto } from '@/components/seletor-foto';
import { enderecoTexto, mascaraCep, soDigitos, validarEndereco, type Endereco } from '@/lib/cep';
import { agendaPadrao } from '@/lib/agenda';
import { ESPECIES, PORTES, TODAS_ESPECIES, TODOS_PORTES } from '@/lib/atendimento';
import { useWatch } from '@/lib/hooks';
import { confirm } from '@/lib/notify';
import type { ChavePreco, Especie, Porte, Precos, TipoServico } from '@/lib/types';
import { watchMeusDocs } from '@/lib/verificacao';

const reais = (c?: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

/** Cadastro inicial (onboarding) e edição dos dados, para tutor e prestador. */
export default function MeusDados() {
  const { user, perfil, loading } = useAuth();
  // O formulário inicializa o estado a partir do perfil: só monta depois que ele carregou.
  if (loading) return <Carregando />;
  if (!user || !perfil) return <Redirect href="/" />;
  return <Formulario />;
}

function Formulario() {
  const { user, perfil, contato } = useAuth();
  const prestador = perfil?.papel === 'prestador';

  const [foto, setFoto] = useState<string | null>(perfil?.foto ?? null);
  const [nome, setNome] = useState(perfil?.nome ?? '');
  const [telefone, setTelefone] = useState(contato?.telefone ?? '');
  const [end, setEnd] = useState<Endereco>({
    cep: contato?.cep ?? '',
    rua: contato?.rua ?? '',
    numero: contato?.numero ?? '',
    complemento: contato?.complemento ?? '',
    bairro: perfil?.bairro ?? '',
    cidade: perfil?.cidade ?? '',
    uf: perfil?.uf ?? '',
  });
  const [servicos, setServicos] = useState<TipoServico[]>(perfil?.servicos ?? []);
  const [precos, setPrecos] = useState<Partial<Record<ChavePreco, string>>>(() =>
    Object.fromEntries(Object.entries(perfil?.precos ?? {}).map(([k, v]) => [k, reais(v)])),
  );
  const [petExtra, setPetExtra] = useState(perfil?.precos?.petExtra ? reais(perfil.precos.petExtra) : '');
  const [especies, setEspecies] = useState<Especie[]>(perfil?.especies ?? TODAS_ESPECIES);
  const [portes, setPortes] = useState<Porte[]>(perfil?.portes ?? TODOS_PORTES);
  const [anos, setAnos] = useState(perfil?.anosExperiencia ? String(perfil.anosExperiencia) : '');
  const [bio, setBio] = useState(perfil?.bio ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const meusDocs = useWatch(watchMeusDocs, user && prestador ? [user.uid] : null);
  const cnhAprovada = meusDocs?.some((d) => d.tipo === 'cnh' && d.status === 'aprovado') ?? false;

  if (!user || !perfil) return <Redirect href="/" />;

  const chaves = servicos.flatMap((s) => chavesDoServico[s]);
  // Hospedagem é na casa do cuidador: endereço completo (liberado ao tutor só no aceite).
  const hospeda = prestador && servicos.includes('petsitter');
  const enderecoCompleto = !prestador || hospeda;

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Informe seu nome.');
    if (soDigitos(telefone).length < 10) return setErro('Informe um telefone com DDD.');
    // Tutor: endereço completo (onde o pet é buscado). Prestador: só a região (perfil público), ou completo se hospeda.
    const erroEndereco = validarEndereco(end, enderecoCompleto);
    if (erroEndereco) return setErro(erroEndereco);

    const precosCentavos: Precos = {};
    if (prestador) {
      if (servicos.length === 0) return setErro('Escolha pelo menos um serviço.');
      if (especies.length === 0) return setErro('Escolha pelo menos um tipo de pet que você atende.');
      if (portes.length === 0) return setErro('Escolha pelo menos um porte que você atende.');
      for (const k of chaves) {
        const v = parseReais(precos[k] ?? '');
        if (!v) return setErro(`Informe o preço: ${chavePrecoLabel[k]}.`);
        precosCentavos[k] = v;
      }
      if (petExtra.trim()) {
        const v = parseReais(petExtra);
        if (!v) return setErro('Preço do pet adicional inválido (ou deixe em branco).');
        precosCentavos.petExtra = v;
      }
    }

    // Passou a oferecer transporte sem CNH aprovada: perde o selo até a CNH ser aprovada (regras exigem).
    const perdeSelo =
      prestador && !!perfil?.verificado && servicos.includes('transporte') && !cnhAprovada && !perfil.servicos?.includes('transporte');
    if (perdeSelo && !(await confirm('Selo de verificado', 'Transporte exige CNH aprovada. Você perde o selo até enviar a CNH e ela ser aprovada. Continuar?', 'Continuar'))) {
      return;
    }

    setSalvando(true);
    try {
      await salvarPerfil(
        user!.uid,
        {
          nome: nome.trim(),
          foto,
          bairro: end.bairro.trim(),
          cidade: end.cidade.trim(),
          uf: end.uf.trim(),
          onboarded: true,
          ...(perdeSelo && { verificado: false as const }),
          ...(prestador && {
            servicos,
            especies,
            portes,
            precos: precosCentavos,
            anosExperiencia: Number(anos) || 0,
            bio: bio.trim(),
            // Primeiro cadastro: começa com seg–sáb; ajusta depois na aba Agenda.
            ...(!perfil?.agenda && { agenda: agendaPadrao }),
          }),
        },
        prestador && !hospeda
          ? { telefone: telefone.trim(), cep: mascaraCep(end.cep) }
          : {
              telefone: telefone.trim(),
              cep: mascaraCep(end.cep),
              rua: end.rua.trim(),
              numero: end.numero.trim(),
              complemento: end.complemento.trim(),
              endereco: enderecoTexto(end),
            },
      );
      if (perfil?.onboarded && router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      setErro('Não foi possível salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      {!perfil.onboarded && (
        <Texto suave>
          {prestador
            ? 'Complete seu cadastro para aparecer para os tutores.'
            : 'Complete seu cadastro para solicitar serviços.'}
        </Texto>
      )}
      <SeletorFoto foto={foto} onChange={setFoto} nome={nome || perfil.nome} titulo="Foto de perfil" tamanho={104} />
      <Campo rotulo="Nome" value={nome} onChangeText={setNome} />
      <Campo rotulo="Telefone (privado)" icone="call-outline" placeholder="(11) 90000-0000" value={telefone} onChangeText={(t) => setTelefone(mascaraTelefone(t))} keyboardType="phone-pad" />
      <Subtitulo>{prestador ? 'Onde você atende' : 'Seu endereço'}</Subtitulo>
      <CamposEndereco valor={end} onChange={setEnd} completo={enderecoCompleto} />
      <Texto suave tamanho={13}>
        {hospeda
          ? 'Tutores veem só o seu bairro e cidade. Na hospedagem em que o tutor leva o pet, o endereço completo é liberado a ele só depois que você aceitar.'
          : prestador
          ? 'Tutores veem só o seu bairro e cidade.'
          : 'Rua, número e telefone só são mostrados ao prestador depois que ele aceitar um pedido seu. Os outros veem só o bairro.'}
      </Texto>

      {prestador && (
        <>
          <Subtitulo>Serviços que você oferece</Subtitulo>
          <ChipsMulti
            valor={servicos}
            onChange={setServicos}
            opcoes={(Object.keys(servicoLabel) as TipoServico[]).map((s) => ({
              valor: s,
              rotulo: `${servicoLabel[s].emoji} ${servicoLabel[s].titulo}`,
            }))}
          />
          {chaves.length > 0 && <Rotulo>Seus preços (R$)</Rotulo>}
          {chaves.map((k) => (
            <Campo
              key={k}
              rotulo={chavePrecoLabel[k]}
              value={precos[k] ?? ''}
              onChangeText={(v) => setPrecos((p) => ({ ...p, [k]: v }))}
              keyboardType="decimal-pad"
              placeholder="0,00"
            />
          ))}
          {(servicos.includes('passeio') || servicos.includes('petsitter')) && (
            <>
              <Campo
                rotulo="Pet adicional no mesmo passeio/hospedagem (por diária, opcional)"
                value={petExtra}
                onChangeText={setPetExtra}
                keyboardType="decimal-pad"
                placeholder="Em branco = só um pet por pedido"
              />
            </>
          )}
          <Subtitulo>Pets que você atende</Subtitulo>
          <ChipsMulti valor={especies} onChange={setEspecies} opcoes={ESPECIES} />
          <Rotulo>Porte</Rotulo>
          <ChipsMulti valor={portes} onChange={setPortes} opcoes={PORTES} />
          <Texto suave tamanho={13}>
            Pedidos de pets fora disso não chegam até você.
          </Texto>
          <Campo rotulo="Anos de experiência" value={anos} onChangeText={setAnos} keyboardType="number-pad" />
          <Campo rotulo="Sobre você" value={bio} onChangeText={setBio} multiline placeholder="Sua experiência com pets..." />
        </>
      )}

      <Erro>{erro}</Erro>
      <Botao titulo="Salvar" onPress={salvar} carregando={salvando} />
    </Tela>
  );
}
