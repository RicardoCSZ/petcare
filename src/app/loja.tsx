import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { CamposEndereco } from '@/components/campos-endereco';
import { CapaAjustavel } from '@/components/capa-ajustavel';
import { EditorSemana } from '@/components/editor-semana';
import { Expansivel } from '@/components/expansivel';
import { SeletorFoto } from '@/components/seletor-foto';
import { Botao, Campo, Cartao, Carregando, Erro, Nota, Subtitulo, Tela, Texto, cores, raio, type NomeIcone } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { abertoAgora, agendaPadrao } from '@/lib/agenda';
import { agendamentoAtivo, watchAgendamentosLoja } from '@/lib/agendamentos';
import { ehNovo, useAgendaVistaEm } from '@/lib/novidades-loja';
import { salvarPerfil, watchPedidosLoja } from '@/lib/api';
import { enderecoVazio, validarEndereco, type Endereco } from '@/lib/cep';
import { brl, ehProprio, mascaraTelefone, nomeServico, servicoPetShopLabel, statusFinais } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import {
  IDS_PROPRIOS,
  NOME_PROPRIO_MAX,
  PRECO_MAX,
  SERVICOS_LOJA,
  STATUS_LOJA,
  ajustarFotoLoja,
  completarGeoLoja,
  cnpjValido,
  formatarCnpj,
  lojaAprovada,
  salvarLoja,
  servicosDaLoja,
  watchMinhaLoja,
} from '@/lib/lojas';
import { confirm, notify } from '@/lib/notify';
import type { PetShop, ServicoFixo, ServicoPetShop, ServicoProprio } from '@/lib/types';

const ICONE: Record<ServicoFixo, NomeIcone> = {
  banho: 'water-outline',
  tosa: 'cut-outline',
  banho_tosa: 'sparkles-outline',
  veterinario: 'medkit-outline',
  unhas: 'hand-left-outline',
  higiene: 'happy-outline',
};

/** Pet shop: cadastro da loja e dos serviços com preço; depois, situação da análise e edição. */
export default function MinhaLoja() {
  const { user, perfil, loading, logout } = useAuth();
  const loja = useWatch(watchMinhaLoja, user ? [user.uid] : null);
  const pedidos = useWatch(watchPedidosLoja, user ? [user.uid] : null);
  const levados = useWatch(watchAgendamentosLoja, user ? [user.uid] : null);
  const vistaEm = useAgendaVistaEm(user?.uid);
  const [editando, setEditando] = useState(false);
  // Loja antiga sem coordenada: completa uma vez (a distância aparece na lista do tutor).
  const semGeo = !!loja && !loja.geo;
  useEffect(() => {
    if (semGeo && loja) void completarGeoLoja(loja).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semGeo]);

  if (loading || (user && loja === undefined)) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel !== 'petshop') return <Redirect href="/" />;

  async function sair() {
    if (!(await confirm('Sair', 'Deseja sair da sua conta?', 'Sair'))) return;
    await logout();
    router.replace('/login');
  }

  if (!loja || editando) {
    return <FormLoja uid={user.uid} loja={loja ?? null} onFim={() => setEditando(false)} />;
  }

  const st = STATUS_LOJA[loja.status ?? 'aprovado'];
  const aprovada = lojaAprovada(loja);
  const servicos = servicosDaLoja(loja);
  const menorPreco = Math.min(...servicos.map((sv) => loja.servicos[sv] ?? Infinity));
  // Transportes com motorista + agendamentos em que o tutor leva o pet.
  // Agendamentos que chegaram depois da última visita à agenda: bolinha vermelha.
  const novos =
    (pedidos ?? []).filter((p) => !statusFinais.includes(p.status) && ehNovo(p.tempos.aguardando, vistaEm)).length +
    (levados ?? []).filter((a) => agendamentoAtivo(a) && ehNovo(a.criadoEm, vistaEm)).length;
  const emAberto = [
    ...(pedidos ?? []).filter((p) => !statusFinais.includes(p.status)).map((p) => p.status as string),
    ...(levados ?? []).filter(agendamentoAtivo).map((a) => a.status as string),
  ];
  const naLoja = emAberto.filter((x) => x === 'no_petshop' || x === 'servico_iniciado').length;
  const prontos = emAberto.filter((x) => x === 'pronto_retorno').length;
  const proximos = emAberto.length - naLoja - prontos;
  const aberta = abertoAgora(loja.semana, new Date());

  return (
    <Tela>
      {!aprovada && (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: st.fundo, borderRadius: raio.g, padding: 14 }}>
          <Ionicons name={st.icone} size={26} color={st.cor} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: st.cor }}>{st.rotulo}</Text>
            <Text style={{ color: cores.texto, fontSize: 13, lineHeight: 18 }}>{st.texto}</Text>
            {loja.status === 'recusado' && loja.motivo ? <Text style={{ color: cores.perigo, fontWeight: '700', marginTop: 4 }}>Motivo: {loja.motivo}</Text> : null}
          </View>
        </View>
      )}

      {/* Capa, nome e situação da loja */}
      <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
        {loja.foto ? (
          <CapaAjustavel uri={loja.foto} ajuste={loja.fotoAjuste} altura={150} raio={0} onSalvar={(a) => ajustarFotoLoja(loja.id, a)} />
        ) : (
          <LinearGradient colors={[cores.azulClaro, '#CFE0FA']} style={{ height: 110, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="storefront" size={54} color={cores.azul} />
          </LinearGradient>
        )}
        <View style={{ padding: 14, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto }}>{loja.nome}</Text>
              {loja.avaliacoes ? <Nota nota={loja.avaliacao} total={loja.avaliacoes} /> : <Texto suave tamanho={13}>Sem avaliações ainda</Texto>}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pilula icone={st.icone} texto={st.rotulo} cor={st.cor} fundo={st.fundo} />
            {aberta != null && (
              <Pilula
                icone={aberta ? 'storefront' : 'moon'}
                texto={aberta ? 'Aberta agora' : 'Fechada agora'}
                cor={aberta ? cores.sucesso : cores.textoSuave}
                fundo={aberta ? '#E3F3EC' : cores.fundo}
              />
            )}
          </View>
          <View style={{ marginTop: 6 }}>
            <Botao titulo="Editar informações da loja" icone={<Ionicons name="create-outline" size={18} color="#fff" />} onPress={() => setEditando(true)} />
          </View>
        </View>
      </View>

      {/* Movimento da loja */}
      {aprovada && (
        <Cartao style={{ gap: 12 }}>
          <Subtitulo>Movimento</Subtitulo>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Numero valor={proximos} rotulo="Agendados" icone="calendar-outline" cor={cores.primaria} novos={novos} />
            <Numero valor={naLoja} rotulo="Na loja agora" icone="paw-outline" cor={cores.azul} />
            <Numero valor={prontos} rotulo="Prontos" icone="checkmark-done-outline" cor={cores.aviso} />
          </View>
          {novos > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: cores.perigoClaro, borderRadius: 12, padding: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cores.perigo }} />
              <Text style={{ flex: 1, color: cores.perigo, fontWeight: '800' }}>
                {novos === 1 ? 'Você tem 1 agendamento novo' : `Você tem ${novos} agendamentos novos`}
              </Text>
            </View>
          )}
          <Botao titulo={novos ? 'Ver agendamentos novos' : 'Abrir agenda'} icone={<Ionicons name="calendar" size={18} color="#fff" />} onPress={() => router.push('/loja-agenda')} />
        </Cartao>
      )}

      {/* Dados da loja: cada parte abre ao tocar */}
      <Cartao style={{ paddingVertical: 2 }}>
        <Expansivel
          primeiro
          icone="pricetags-outline"
          titulo="Serviços e preços"
          resumo={`${servicos.length} serviço${servicos.length === 1 ? '' : 's'}${Number.isFinite(menorPreco) ? ` · a partir de ${brl(menorPreco)}` : ''}`}>
          {servicos.map((sv) => (
            <View key={sv} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name={ehProprio(sv) ? 'star-outline' : ICONE[sv]} size={18} color={cores.primaria} />
              <Text style={{ flex: 1, color: cores.texto }}>{nomeServico(sv, loja.nomesProprios)}</Text>
              <Text style={{ fontWeight: '800', color: cores.texto }}>{brl(loja.servicos[sv]!)}</Text>
            </View>
          ))}
          <Texto suave tamanho={12}>
            O tutor paga o serviço direto na loja. Ele mesmo leva o pet ou chama um motorista do PetCare.
          </Texto>
        </Expansivel>
        <Expansivel icone="location-outline" titulo="Endereço e contato" resumo={loja.endereco}>
          <Linha icone="location-outline" texto={loja.endereco} />
          {loja.telefone ? <Linha icone="call-outline" texto={loja.telefone} /> : null}
          {loja.cnpj ? <Linha icone="business-outline" texto={`CNPJ ${formatarCnpj(loja.cnpj)}`} /> : null}
        </Expansivel>
        <Expansivel icone="time-outline" titulo="Horário de funcionamento" resumo={loja.horario || 'Não informado'}>
          <Linha icone="time-outline" texto={loja.horario || 'Não informado'} />
        </Expansivel>
        {loja.descricao ? (
          <Expansivel icone="chatbubble-ellipses-outline" titulo="Sobre a loja" resumo={loja.descricao}>
            <Text style={{ color: cores.texto, lineHeight: 20 }}>{loja.descricao}</Text>
          </Expansivel>
        ) : null}
        <Pressable
          onPress={() => setEditando(true)}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderTopWidth: 1, borderTopColor: cores.borda, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}>
          <Ionicons name="create-outline" size={18} color={cores.primaria} />
          <Text style={{ color: cores.primaria, fontWeight: '800' }}>Editar serviços, endereço e horário</Text>
        </Pressable>
      </Cartao>

      <View style={{ gap: 8 }}>
        <Subtitulo>Conta</Subtitulo>
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          <Atalho primeiro icone="notifications-outline" texto="Notificações" onPress={() => router.push('/notificacoes')} />
          <Atalho icone="help-buoy-outline" texto="Fale com a gente" onPress={() => router.push('/suporte')} />
          <Atalho icone="settings-outline" texto="Configurações" onPress={() => router.push('/configuracoes')} />
          <Atalho icone="document-lock-outline" texto="Termos e privacidade" onPress={() => router.push('/termos')} />
          <Atalho icone="log-out-outline" texto="Sair" cor={cores.perigo} onPress={sair} />
        </View>
      </View>
    </Tela>
  );
}

function Pilula({ icone, texto, cor, fundo }: { icone: NomeIcone; texto: string; cor: string; fundo: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: fundo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Ionicons name={icone} size={13} color={cor} />
      <Text style={{ color: cor, fontWeight: '700', fontSize: 12 }}>{texto}</Text>
    </View>
  );
}

function Numero({ valor, rotulo, icone, cor, novos = 0 }: { valor: number; rotulo: string; icone: NomeIcone; cor: string; novos?: number }) {
  return (
    <Pressable
      onPress={() => router.push('/loja-agenda')}
      accessibilityRole="button"
      accessibilityLabel={`${valor} ${rotulo}`}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 2, backgroundColor: cores.fundo, borderRadius: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icone} size={18} color={cor} />
      <Text style={{ fontSize: 22, fontWeight: '800', color: valor ? cores.texto : cores.textoSuave }}>{valor}</Text>
      <Text style={{ fontSize: 12, color: cores.textoSuave, textAlign: 'center' }}>{rotulo}</Text>
      {novos > 0 && (
        <View
          accessibilityLabel={`${novos} novo(s)`}
          style={{ position: 'absolute', top: -6, right: -6, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: cores.perigo, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{novos}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Linha({ icone, texto }: { icone: NomeIcone; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={icone} size={16} color={cores.textoSuave} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: cores.texto, lineHeight: 20 }}>{texto}</Text>
    </View>
  );
}

function Atalho({ icone, texto, onPress, cor = cores.texto, primeiro }: { icone: NomeIcone; texto: string; onPress: () => void; cor?: string; primeiro?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: primeiro ? 0 : 1, borderTopColor: cores.borda, backgroundColor: pressed ? cores.fundo : '#fff' })}>
      <Ionicons name={icone} size={20} color={cor} />
      <Text style={{ flex: 1, color: cor, fontWeight: '600' }}>{texto}</Text>
      <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
    </Pressable>
  );
}

const centavosParaTexto = (c?: number) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const textoParaCentavos = (t: string) => Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);

function FormLoja({ uid, loja, onFim }: { uid: string; loja: PetShop | null; onFim: () => void }) {
  const [nome, setNome] = useState(loja?.nome ?? '');
  const [cnpj, setCnpj] = useState(loja?.cnpj ? formatarCnpj(loja.cnpj) : '');
  const [telefone, setTelefone] = useState(mascaraTelefone(loja?.telefone ?? ''));
  const [end, setEnd] = useState<Endereco>(
    loja
      ? { cep: loja.cep ?? '', rua: loja.rua ?? '', numero: loja.numero ?? '', complemento: loja.complemento ?? '', bairro: loja.bairro ?? '', cidade: loja.cidade ?? '', uf: loja.uf ?? '' }
      : enderecoVazio,
  );
  const [semana, setSemana] = useState(loja?.semana ?? agendaPadrao.semana);
  const [foto, setFoto] = useState<string | null>(loja?.foto ?? null);
  const [descricao, setDescricao] = useState(loja?.descricao ?? '');
  const [precos, setPrecos] = useState<Partial<Record<ServicoPetShop, string>>>(() =>
    Object.fromEntries(SERVICOS_LOJA.filter((s) => loja?.servicos[s] != null).map((s) => [s, centavosParaTexto(loja!.servicos[s])])),
  );
  // Serviços criados pela loja (nome + preço), além dos fixos.
  const [proprios, setProprios] = useState<{ id: ServicoProprio; nome: string; preco: string }[]>(() =>
    IDS_PROPRIOS.filter((s) => loja?.servicos[s] != null).map((s) => ({ id: s, nome: loja?.nomesProprios?.[s] ?? '', preco: centavosParaTexto(loja!.servicos[s]) })),
  );
  const mudarProprio = (id: ServicoProprio, campo: 'nome' | 'preco', valor: string) =>
    setProprios((l) => l.map((p) => (p.id === id ? { ...p, [campo]: valor } : p)));
  function novoProprio() {
    const livre = IDS_PROPRIOS.find((s) => !proprios.some((p) => p.id === s));
    if (livre) setProprios((l) => [...l, { id: livre, nome: '', preco: '' }]);
  }
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    if (nome.trim().length < 3) return setErro('Informe o nome da loja.');
    if (cnpj && !cnpjValido(cnpj)) return setErro('CNPJ inválido (ou deixe em branco).');
    if (telefone.replace(/\D/g, '').length < 10) return setErro('Informe o telefone com DDD.');
    const e = validarEndereco(end, true);
    if (e) return setErro(e);
    const servicos: Partial<Record<ServicoPetShop, number>> = {};
    for (const s of SERVICOS_LOJA) {
      if (precos[s] == null) continue;
      const v = textoParaCentavos(precos[s]!);
      if (!Number.isFinite(v) || v <= 0 || v > PRECO_MAX) return setErro(`Preço inválido em ${servicoPetShopLabel[s].titulo}.`);
      servicos[s] = v;
    }
    const nomesProprios: Partial<Record<ServicoProprio, string>> = {};
    for (const p of proprios) {
      const n = p.nome.trim();
      if (n.length < 2) return setErro('Dê um nome a cada serviço da loja (ou apague o que não usar).');
      const v = textoParaCentavos(p.preco);
      if (!Number.isFinite(v) || v <= 0 || v > PRECO_MAX) return setErro(`Preço inválido em ${n}.`);
      servicos[p.id] = v;
      nomesProprios[p.id] = n;
    }
    if (!Object.keys(servicos).length) return setErro('Marque ao menos um serviço com preço.');
    if (!Object.values(semana).some(Boolean)) return setErro('Ligue ao menos um dia de funcionamento.');
    setSalvando(true);
    try {
      const status = await salvarLoja(uid, { nome, endereco: end, telefone, cnpj, descricao, semana, foto, servicos, nomesProprios }, loja);
      // Primeira vez: a conta fica pronta (bairro e cidade aparecem como região).
      if (!loja) await salvarPerfil(uid, { onboarded: true, bairro: end.bairro, cidade: end.cidade, uf: end.uf }, { telefone: telefone.trim() });
      notify(status === 'pendente' ? 'Enviado para análise' : 'Loja atualizada', status === 'pendente' ? 'Avisamos você assim que a loja for aprovada.' : 'As mudanças já aparecem para os tutores.');
      onFim();
    } catch {
      setErro('Não foi possível salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  const reanalise = !!loja && loja.status !== 'pendente';

  return (
    <Tela>
      {!loja && (
        <View style={{ gap: 6, alignItems: 'center', paddingTop: 4 }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: cores.texto }}>Cadastre seu pet shop</Text>
          <Texto suave centro>
            Tutores escolhem sua loja e um motorista do PetCare leva e traz o pet. Você recebe os serviços direto no balcão.
          </Texto>
        </View>
      )}
      <Secao icone="storefront-outline" titulo="Sua loja">
        <SeletorFoto foto={foto} onChange={setFoto} iconeVazio="storefront" titulo="Foto da loja" tamanho={110} />

        <Campo rotulo="Nome da loja" value={nome} onChangeText={setNome} maxLength={80} placeholder="Ex.: Pet Shop Amigo Pet" />
        <Campo rotulo="Sobre a loja (opcional)" value={descricao} onChangeText={setDescricao} multiline maxLength={300} placeholder="Ex.: Banho com produtos hipoalergênicos, tosa na tesoura…" />
        <Campo
          rotulo="CNPJ (opcional)"
          icone="business-outline"
          value={cnpj}
          onChangeText={(v) => setCnpj(formatarCnpj(v))}
          keyboardType="number-pad"
          maxLength={18}
          placeholder="00.000.000/0000-00"
        />
      </Secao>

      <Secao icone="location-outline" titulo="Contato e endereço">
        <Campo
          rotulo="Telefone / WhatsApp"
          icone="call-outline"
          value={telefone}
          onChangeText={(t) => setTelefone(mascaraTelefone(t))}
          keyboardType="phone-pad"
          maxLength={15}
          placeholder="(11) 99999-9999"
        />
        <CamposEndereco valor={end} onChange={setEnd} completo />
      </Secao>

      <Secao icone="time-outline" titulo="Horário de funcionamento" dica="Ligue os dias em que a loja abre e toque no horário para mudar.">
        <EditorSemana semana={semana} onChange={setSemana} textoFechado="Fechado" />
      </Secao>

      <Secao icone="pricetags-outline" titulo="Serviços e preços" dica="Marque o que a loja faz e o preço base. Pode mudar quando quiser.">
        <View style={{ backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
          {SERVICOS_LOJA.map((s, i) => {
            const ativo = precos[s] != null;
            return (
              <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda }}>
                <Pressable
                  onPress={() => setPrecos((p) => (ativo ? Object.fromEntries(Object.entries(p).filter(([k]) => k !== s)) : { ...p, [s]: '' }))}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ativo }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <Ionicons name={ativo ? 'checkbox' : 'square-outline'} size={22} color={ativo ? cores.primaria : cores.textoSuave} />
                  <Ionicons name={ICONE[s]} size={18} color={cores.primaria} />
                  <Text style={{ color: cores.texto, fontWeight: ativo ? '700' : '500' }}>{servicoPetShopLabel[s].titulo}</Text>
                </Pressable>
                {ativo && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: cores.borda, borderRadius: 10, paddingHorizontal: 8, width: 110 }}>
                    <Text style={{ color: cores.textoSuave }}>R$ </Text>
                    <TextInput
                      value={precos[s]}
                      onChangeText={(v) => setPrecos((p) => ({ ...p, [s]: v.replace(/[^\d,]/g, '') }))}
                      keyboardType="decimal-pad"
                      placeholder="0,00"
                      placeholderTextColor={cores.textoSuave}
                      accessibilityLabel={`Preço de ${servicoPetShopLabel[s].titulo}`}
                      style={{ flex: 1, paddingVertical: 8, color: cores.texto, fontWeight: '700' }}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <View style={{ gap: 4, marginTop: 4 }}>
          <Text style={{ fontWeight: '800', color: cores.texto }}>Serviços da sua loja</Text>
          <Texto suave tamanho={13}>
            Tem algo que não está na lista? Crie com nome e preço (ex.: hidratação, spa, tosa higiênica). Até {IDS_PROPRIOS.length}.
          </Texto>
        </View>
        {proprios.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: raio.g, borderWidth: 1, borderColor: cores.borda, padding: 10 }}>
            <Ionicons name="star-outline" size={18} color={cores.primaria} />
            <TextInput
              value={p.nome}
              onChangeText={(v) => mudarProprio(p.id, 'nome', v)}
              maxLength={NOME_PROPRIO_MAX}
              placeholder="Nome do serviço"
              placeholderTextColor={cores.textoSuave}
              accessibilityLabel="Nome do serviço"
              style={{ flex: 1, paddingVertical: 8, color: cores.texto, fontWeight: '600' }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: cores.borda, borderRadius: 10, paddingHorizontal: 8, width: 100 }}>
              <Text style={{ color: cores.textoSuave }}>R$ </Text>
              <TextInput
                value={p.preco}
                onChangeText={(v) => mudarProprio(p.id, 'preco', v.replace(/[^\d,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="0,00"
                placeholderTextColor={cores.textoSuave}
                accessibilityLabel={`Preço de ${p.nome || 'serviço'}`}
                style={{ flex: 1, paddingVertical: 8, color: cores.texto, fontWeight: '700' }}
              />
            </View>
            <Pressable onPress={() => setProprios((l) => l.filter((x) => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`Apagar ${p.nome || 'serviço'}`} hitSlop={8}>
              <Ionicons name="trash-outline" size={20} color={cores.perigo} />
            </Pressable>
          </View>
        ))}
        {proprios.length < IDS_PROPRIOS.length && (
          <Pressable
            onPress={novoProprio}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: raio.g, padding: 12 }}>
            <Ionicons name="add" size={20} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Adicionar serviço</Text>
          </Pressable>
        )}
      </Secao>

      {reanalise ? (
        <Texto suave tamanho={12}>
          As mudanças aparecem na hora para os tutores.
        </Texto>
      ) : null}
      <Erro>{erro}</Erro>
      <Botao titulo={loja ? 'Salvar' : 'Enviar para análise'} carregando={salvando} onPress={salvar} />
      {loja ? <Botao titulo="Cancelar" variante="claro" onPress={onFim} /> : null}
    </Tela>
  );
}

/** Bloco do formulário: título com ícone, dica e os campos num cartão. */
function Secao({ icone, titulo, dica, children }: { icone: NomeIcone; titulo: string; dica?: string; children: ReactNode }) {
  return (
    <Cartao style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name={icone} size={20} color={cores.primaria} />
          <Subtitulo>{titulo}</Subtitulo>
        </View>
        {dica ? (
          <Texto suave tamanho={13}>
            {dica}
          </Texto>
        ) : null}
      </View>
      {children}
    </Cartao>
  );
}
