import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Erro, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { EditorFotoVeiculo } from '@/components/foto-veiculo';
import { useAuth } from '@/context/AuthContext';
import { salvarPerfil } from '@/lib/api';
import { useWatch } from '@/lib/hooks';
import { escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { confirm, notify } from '@/lib/notify';
import {
  ANO_MIN_VEICULO,
  DOCS_TRANSPORTE,
  IMAGEM_DOC,
  MAX_IMAGEM,
  STATUS_DOC,
  TIPOS_DOC,
  cpfValido,
  docsObrigatorios,
  enviarDoc,
  formatarCpf,
  getImagemDoc,
  formatarPlaca,
  placaValida,
  textoVeiculo,
  watchMeusDocs,
  type DefDoc,
  type DocVerificacao,
} from '@/lib/verificacao';

/** Tela 16 — Verificação do prestador: situação + envio dos documentos. */
export default function Documentos() {
  const { user, perfil, loading } = useAuth();
  const docs = useWatch(watchMeusDocs, user ? [user.uid] : null);

  if (loading) return <Carregando />;
  if (!user || perfil?.papel !== 'prestador') return <Redirect href="/" />;
  if (!docs) return <Carregando />;

  const obrigatorios = docsObrigatorios(perfil);
  const porTipo = Object.fromEntries(docs.map((d) => [d.tipo, d])) as Partial<Record<string, DocVerificacao>>;
  const enviados = obrigatorios.filter((t) => porTipo[t]).length;
  const recusados = obrigatorios.filter((t) => porTipo[t]?.status === 'recusado').length;

  const situacao = perfil.verificado
    ? { titulo: 'Perfil verificado', texto: 'Tutores veem seu selo e você aparece primeiro nas buscas.', cor: cores.sucesso }
    : recusados
      ? { titulo: 'Ajuste necessário', texto: 'Algum documento foi recusado. Veja o motivo e envie outra foto.', cor: cores.perigo }
      : enviados === obrigatorios.length
        ? { titulo: 'Seu perfil está em análise', texto: 'Estamos verificando seus documentos e informações. A verificação costuma levar até 2 dias úteis.', cor: cores.aviso }
        : { titulo: 'Verifique seu perfil', texto: 'Envie fotos legíveis dos documentos. Com todos os obrigatórios aprovados, você ganha o selo de verificado.', cor: cores.primaria };

  return (
    <Tela>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="shield-account" size={56} color={situacao.cor} />
        </View>
        <Text style={{ fontSize: 20, fontWeight: '800', color: cores.texto, textAlign: 'center' }}>{situacao.titulo}</Text>
        <Texto suave centro>
          {situacao.texto}
        </Texto>
      </View>

      <Cartao style={{ gap: 10 }}>
        {obrigatorios.map((t) => {
          const d = porTipo[t];
          const def = TIPOS_DOC.find((x) => x.tipo === t)!;
          const icone: NomeIcone = d?.status === 'aprovado' ? 'checkmark-circle' : d?.status === 'recusado' ? 'close-circle' : d ? 'time' : 'ellipse-outline';
          const cor = d ? STATUS_DOC[d.status].cor : cores.textoSuave;
          return (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name={icone} size={20} color={cor} />
              <Text style={{ flex: 1, color: cores.texto }}>{def.titulo}</Text>
              <Text style={{ color: cor, fontSize: 12, fontWeight: '700' }}>{d ? STATUS_DOC[d.status].rotulo : 'Pendente'}</Text>
            </View>
          );
        })}
      </Cartao>
      <Texto suave tamanho={12}>
        Seus documentos só são vistos por você e pela equipe do Petrilha.
      </Texto>

      {/* Transporte: CNH + CRLV aprovados liberam os pedidos (independe do selo). */}
      {perfil.servicos?.includes('transporte') && (
        <Cartao style={{ gap: 6, borderColor: perfil.transporteOk ? cores.sucesso : cores.aviso, borderWidth: 1.5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name={perfil.transporteOk ? 'car-sport' : 'car-sport-outline'} size={22} color={perfil.transporteOk ? cores.sucesso : cores.aviso} />
            <Texto negrito>{perfil.transporteOk ? 'Transporte liberado' : 'Transporte bloqueado'}</Texto>
          </View>
          <Texto suave tamanho={13}>
            {perfil.transporteOk
              ? `Você recebe pedidos de transporte${perfil.veiculo ? ` com o ${textoVeiculo(perfil.veiculo)}` : ''}.`
              : 'Para aparecer para os tutores e receber pedidos de transporte, envie a CNH e o documento do carro (CRLV) e aguarde a aprovação.'}
          </Texto>
          <Texto negrito tamanho={14}>
            Foto do carro
          </Texto>
          <Texto suave tamanho={13}>
            Aparece para o tutor e para o pet shop reconhecerem o carro na hora de entregar o pet. Fotografe de lado, com o carro inteiro.
          </Texto>
          <EditorFotoVeiculo foto={perfil.fotoVeiculo} onChange={(foto) => salvarPerfil(perfil.id, { fotoVeiculo: foto })} />
        </Cartao>
      )}

      <Subtitulo>Documentos</Subtitulo>
      {TIPOS_DOC.map((def) => (
        <CartaoDoc
          key={def.tipo}
          def={def}
          obrigatorio={obrigatorios.includes(def.tipo) || (!!perfil.servicos?.includes('transporte') && DOCS_TRANSPORTE.includes(def.tipo))}
          doc={porTipo[def.tipo]}
          uid={user.uid}
          nome={perfil.nome}
        />
      ))}

      <Botao titulo="Voltar para o início" variante="secundario" onPress={() => router.replace('/')} />
    </Tela>
  );
}

function CartaoDoc({ def, obrigatorio, doc, uid, nome }: { def: DefDoc; obrigatorio: boolean; doc?: DocVerificacao; uid: string; nome: string }) {
  const [cpf, setCpf] = useState(doc?.cpf ? formatarCpf(doc.cpf) : '');
  const [modelo, setModelo] = useState(doc?.veiculo?.modelo ?? '');
  const [cor, setCor] = useState(doc?.veiculo?.cor ?? '');
  const [ano, setAno] = useState(doc?.veiculo?.ano ? String(doc.veiculo.ano) : '');
  const [placa, setPlaca] = useState(doc?.veiculo?.placa ? formatarPlaca(doc.veiculo.placa) : '');
  const [trocandoCarro, setTrocandoCarro] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [imagem, setImagem] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const status = doc ? STATUS_DOC[doc.status] : null;
  const pedeCarro = def.tipo === 'crlv';
  // Aprovado fica travado; o CRLV pode ser trocado (outro carro), pausando o transporte até a nova análise.
  const travado = doc?.status === 'aprovado' && !trocandoCarro;
  const pedeCpf = def.tipo === 'identidade';
  const anoAtual = new Date().getFullYear();

  async function enviar() {
    setErro('');
    if (pedeCpf && !cpfValido(cpf)) return setErro('CPF inválido.');
    const anoN = Number(ano);
    if (pedeCarro) {
      if (modelo.trim().length < 2) return setErro('Informe o modelo do carro (ex.: Fiat Argo).');
      if (cor.trim().length < 3) return setErro('Informe a cor do carro.');
      if (!Number.isInteger(anoN) || anoN < ANO_MIN_VEICULO || anoN > anoAtual + 1) return setErro('Ano do carro inválido.');
      if (!placaValida(placa)) return setErro('Placa inválida. Use ABC-1234 ou ABC1D23.');
      if (doc?.status === 'aprovado' && !(await confirm('Trocar de carro', 'Você para de receber pedidos de transporte até o novo CRLV ser aprovado. Continuar?', 'Continuar'))) {
        return;
      }
    }
    const origem = await perguntarOrigem(def.titulo);
    if (!origem) return;
    setEnviando(true);
    try {
      const imagem = await escolherImagem(origem, IMAGEM_DOC);
      if (!imagem) return;
      if (imagem.length > MAX_IMAGEM) return setErro('Imagem grande demais. Tente uma foto mais próxima do documento.');
      await enviarDoc(uid, nome, def.tipo, imagem, pedeCpf ? cpf : undefined, pedeCarro ? { modelo, cor, ano: anoN, placa } : undefined);
      setTrocandoCarro(false);
      notify('Documento enviado', 'A equipe vai analisar em breve.');
    } catch {
      setErro('Não foi possível enviar. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  /** Foto enviada (só o dono e a equipe leem: regras de verificacaoImagens). */
  async function verEnviado() {
    setAbrindo(true);
    try {
      const img = await getImagemDoc(`${uid}_${def.tipo}`);
      if (img) setImagem(img);
      else notify('Documento', 'Não encontramos a foto enviada. Envie de novo.');
    } catch {
      notify('Erro', 'Não foi possível abrir o documento.');
    } finally {
      setAbrindo(false);
    }
  }

  return (
    <Cartao style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={def.icone as NomeIcone} size={20} color={cores.primaria} />
        </View>
        <View style={{ flex: 1 }}>
          <Texto negrito>
            {def.titulo}
            {obrigatorio ? '' : ' (opcional)'}
          </Texto>
          <Texto suave tamanho={13}>
            {def.desc}
          </Texto>
        </View>
        {status && <Text style={{ color: status.cor, fontWeight: '700', fontSize: 12 }}>{status.rotulo}</Text>}
      </View>
      {doc?.status === 'recusado' && doc.motivo ? <Text style={{ color: cores.perigo }}>Motivo: {doc.motivo}</Text> : null}
      {pedeCpf && !travado && <Campo rotulo="CPF" value={cpf} onChangeText={(v) => setCpf(formatarCpf(v))} keyboardType="number-pad" placeholder="000.000.000-00" />}
      {pedeCarro && travado && doc?.veiculo && (
        <Texto tamanho={14}>
          {textoVeiculo(doc.veiculo)} · {formatarPlaca(doc.veiculo.placa)}
        </Texto>
      )}
      {pedeCarro && !travado && (
        <View style={{ gap: 8 }}>
          <Campo rotulo="Modelo" value={modelo} onChangeText={setModelo} placeholder="Ex.: Fiat Argo" maxLength={40} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Cor" value={cor} onChangeText={setCor} placeholder="Ex.: Prata" maxLength={20} />
            </View>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Ano" value={ano} onChangeText={(v) => setAno(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="2020" />
            </View>
          </View>
          <Campo rotulo="Placa" value={placa} onChangeText={(v) => setPlaca(formatarPlaca(v).slice(0, 8))} autoCapitalize="characters" placeholder="ABC1D23" />
          <Texto suave tamanho={12}>
            Modelo e cor aparecem no seu perfil. A placa só é mostrada ao tutor depois que você aceita o transporte.
          </Texto>
        </View>
      )}
      <Erro>{erro}</Erro>
      {doc && (
        <Pressable
          onPress={verEnviado}
          disabled={abrindo}
          accessibilityRole="button"
          accessibilityLabel={`Ver ${def.titulo} enviado`}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
          {abrindo ? <ActivityIndicator size="small" color={cores.primaria} /> : <Ionicons name="eye-outline" size={18} color={cores.primaria} />}
          <Text style={{ color: cores.primaria, fontWeight: '700' }}>Ver documento enviado</Text>
        </Pressable>
      )}
      {pedeCarro && doc?.status === 'aprovado' && !trocandoCarro && (
        <Botao titulo="Trocar de carro" variante="claro" onPress={() => setTrocandoCarro(true)} />
      )}
      {!travado && (
        <Botao
          titulo={doc ? 'Enviar outra foto' : 'Enviar foto'}
          variante={doc ? 'secundario' : 'primario'}
          carregando={enviando}
          icone={<Ionicons name="camera-outline" size={18} color={doc ? cores.primaria : '#fff'} />}
          onPress={enviar}
        />
      )}

      <Modal visible={!!imagem} transparent animationType="fade" onRequestClose={() => setImagem(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }}
          onPress={() => setImagem(null)}
          accessibilityLabel="Fechar documento">
          {imagem && <Image source={{ uri: imagem }} style={{ width: '100%', height: '82%' }} resizeMode="contain" accessibilityLabel={def.titulo} />}
          <Text style={{ color: '#fff', textAlign: 'center', marginTop: 12, fontWeight: '600' }}>{def.titulo}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginTop: 4 }}>Toque para fechar</Text>
        </Pressable>
      </Modal>
    </Cartao>
  );
}
