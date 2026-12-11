import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { CamposEndereco } from './campos-endereco';
import { EditorSemana } from './editor-semana';
import { SeletorFoto } from './seletor-foto';
import { Botao, Campo, Cartao, Erro, Subtitulo, Tela, Texto, cores, raio, type NomeIcone } from './ui';
import { agendaPadrao } from '@/lib/agenda';
import { salvarPerfil } from '@/lib/api';
import { enderecoVazio, validarEndereco, type Endereco } from '@/lib/cep';
import { mascaraTelefone, servicoPetShopLabel } from '@/lib/format';
import { IDS_PROPRIOS, NOME_PROPRIO_MAX, PRECO_MAX, SERVICOS_LOJA, cnpjValido, formatarCnpj, salvarLoja } from '@/lib/lojas';
import { notify } from '@/lib/notify';
import type { PetShop, ServicoFixo, ServicoPetShop, ServicoProprio } from '@/lib/types';

/** Peças das telas do pet shop (Início, Minha loja e Conta) e o formulário da loja. */

export const ICONE: Record<ServicoFixo, NomeIcone> = {
  banho: 'water-outline',
  tosa: 'cut-outline',
  banho_tosa: 'sparkles-outline',
  veterinario: 'medkit-outline',
  unhas: 'hand-left-outline',
  higiene: 'happy-outline',
};

export function LinhaDado({
  icone,
  cor,
  fundo,
  titulo,
  texto,
  onPress,
  primeiro,
  children,
}: {
  icone: NomeIcone;
  cor: string;
  fundo: string;
  titulo: string;
  texto: string;
  onPress: () => void;
  primeiro?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}: ${texto}. Toque para editar`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 14,
        borderTopWidth: primeiro ? 0 : 1,
        borderTopColor: cores.borda,
        backgroundColor: pressed ? cores.fundo : '#fff',
      })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, color: cores.textoSuave }}>{titulo}</Text>
        <Text style={{ fontSize: 14, color: cores.texto, fontWeight: '600' }} numberOfLines={2}>
          {texto}
        </Text>
        {children}
      </View>
      <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} style={{ marginTop: 10 }} />
    </Pressable>
  );
}

export function Pilula({ icone, texto, cor, fundo }: { icone: NomeIcone; texto: string; cor: string; fundo: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: fundo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Ionicons name={icone} size={13} color={cor} />
      <Text style={{ color: cor, fontWeight: '700', fontSize: 12 }}>{texto}</Text>
    </View>
  );
}

export function Atalho({ icone, texto, onPress, cor = cores.texto, primeiro }: { icone: NomeIcone; texto: string; onPress: () => void; cor?: string; primeiro?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56, borderTopWidth: primeiro ? 0 : 1, borderTopColor: cores.borda, backgroundColor: pressed ? cores.fundo : '#fff' })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cor === cores.texto ? cores.fundo : cores.perigoClaro, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={18} color={cor === cores.texto ? cores.azul : cor} />
      </View>
      <Text style={{ flex: 1, color: cor, fontWeight: '600', fontSize: 15 }}>{texto}</Text>
      <Ionicons name="chevron-forward" size={16} color={cores.textoSuave} />
    </Pressable>
  );
}

const centavosParaTexto = (c?: number) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const textoParaCentavos = (t: string) => Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);

export function FormLoja({ uid, loja, onFim }: { uid: string; loja: PetShop | null; onFim: () => void }) {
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
            Tutores escolhem sua loja e um motorista do Petrilha leva e traz o pet. Você recebe os serviços direto no balcão.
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
