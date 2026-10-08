import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Erro, Subtitulo, Tela, Texto, cores, type NomeIcone } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { escolherImagem, perguntarOrigem } from '@/lib/imagens';
import { notify } from '@/lib/notify';
import {
  IMAGEM_DOC,
  MAX_IMAGEM,
  STATUS_DOC,
  TIPOS_DOC,
  cpfValido,
  docsObrigatorios,
  enviarDoc,
  formatarCpf,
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
        Seus documentos só são vistos por você e pela equipe do PetCare.
      </Texto>

      <Subtitulo>Documentos</Subtitulo>
      {TIPOS_DOC.map((def) => (
        <CartaoDoc key={def.tipo} def={def} obrigatorio={obrigatorios.includes(def.tipo)} doc={porTipo[def.tipo]} uid={user.uid} nome={perfil.nome} />
      ))}

      <Botao titulo="Voltar para o início" variante="secundario" onPress={() => router.replace('/')} />
    </Tela>
  );
}

function CartaoDoc({ def, obrigatorio, doc, uid, nome }: { def: DefDoc; obrigatorio: boolean; doc?: DocVerificacao; uid: string; nome: string }) {
  const [cpf, setCpf] = useState(doc?.cpf ? formatarCpf(doc.cpf) : '');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const status = doc ? STATUS_DOC[doc.status] : null;
  const travado = doc?.status === 'aprovado';
  const pedeCpf = def.tipo === 'identidade';

  async function enviar() {
    setErro('');
    if (pedeCpf && !cpfValido(cpf)) return setErro('CPF inválido.');
    const origem = await perguntarOrigem(def.titulo);
    if (!origem) return;
    setEnviando(true);
    try {
      const imagem = await escolherImagem(origem, IMAGEM_DOC);
      if (!imagem) return;
      if (imagem.length > MAX_IMAGEM) return setErro('Imagem grande demais. Tente uma foto mais próxima do documento.');
      await enviarDoc(uid, nome, def.tipo, imagem, pedeCpf ? cpf : undefined);
      notify('Documento enviado', 'A equipe vai analisar em breve.');
    } catch {
      setErro('Não foi possível enviar. Tente novamente.');
    } finally {
      setEnviando(false);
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
      <Erro>{erro}</Erro>
      {!travado && (
        <Botao
          titulo={doc ? 'Enviar outra foto' : 'Enviar foto'}
          variante={doc ? 'secundario' : 'primario'}
          carregando={enviando}
          icone={<Ionicons name="camera-outline" size={18} color={doc ? cores.primaria : '#fff'} />}
          onPress={enviar}
        />
      )}
    </Cartao>
  );
}
