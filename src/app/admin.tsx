import { Redirect } from 'expo-router';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, Text, View } from 'react-native';

import { Botao, Campo, Carregando, Cartao, Linha, Subtitulo, Tela, Texto } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { watchTodosPrestadores } from '@/lib/api';
import { db } from '@/lib/firebase';
import { dataHora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import {
  analisarDoc,
  formatarCpf,
  formatarPlaca,
  getImagemDoc,
  SITUACAO_ROSTO,
  textoVeiculo,
  tituloDoc,
  watchDocsPendentes,
  watchRosto,
  type DocVerificacao,
} from '@/lib/verificacao';

/** Admin: fila de documentos (mais antigos primeiro) e situação dos prestadores. */
export default function Admin() {
  const { user, isAdmin, loading } = useAuth();
  const pendentes = useWatch(watchDocsPendentes, isAdmin ? [] : null);
  const prestadores = useWatch(watchTodosPrestadores, isAdmin ? [] : null);
  const [imagem, setImagem] = useState<string | null>(null);

  if (loading) return <Carregando />;
  if (!isAdmin) return <Redirect href="/" />;
  if (!pendentes || !prestadores) return <Carregando />;

  async function ver(d: DocVerificacao) {
    const img = await getImagemDoc(d.id).catch(() => null);
    if (img) setImagem(img);
    else notify('Erro', 'Imagem não encontrada.');
  }

  return (
    <Tela>
      <Subtitulo>Documentos em análise ({pendentes.length})</Subtitulo>
      {pendentes.length === 0 && <Texto suave>Nada na fila. 🎉</Texto>}
      {pendentes.map((d) => (
        <CartaoAnalise key={d.id} doc={d} proprio={d.uid === user?.uid} onVer={() => ver(d)} />
      ))}

      <Subtitulo>Prestadores</Subtitulo>
      {prestadores.map((p) => (
        <Cartao key={p.id}>
          <Linha>
            <Texto negrito>{p.nome}</Texto>
            <Texto>{p.verificado ? '✅ Verificado' : 'Não verificado'}</Texto>
          </Linha>
          <Texto suave>{[p.bairro, p.cidade].filter(Boolean).join(', ')}</Texto>
          <TelefoneAdmin uid={p.id} />
          {p.servicos?.includes('transporte') && (
            <Texto suave>{p.transporteOk ? `🚗 Transporte liberado${p.veiculo ? ` · ${textoVeiculo(p.veiculo)}` : ''}` : '🚫 Transporte sem CNH/CRLV aprovados'}</Texto>
          )}
        </Cartao>
      ))}

      <Modal visible={!!imagem} transparent animationType="fade" onRequestClose={() => setImagem(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center' }} onPress={() => setImagem(null)}>
          {imagem && <Image source={{ uri: imagem }} style={{ width: '100%', height: '85%' }} resizeMode="contain" />}
          <Text style={{ color: '#fff', textAlign: 'center', marginTop: 12 }}>Toque para fechar</Text>
        </Pressable>
      </Modal>
    </Tela>
  );
}

function CartaoAnalise({ doc, proprio, onVer }: { doc: DocVerificacao; proprio: boolean; onVer: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function decidir(aprovar: boolean) {
    if (!aprovar && !motivo.trim()) return notify('Informe o motivo', 'O prestador verá o motivo da recusa.');
    setOcupado(true);
    try {
      const verificado = await analisarDoc(doc, aprovar, motivo);
      if (verificado) notify('Selo concedido', `${doc.nome} agora é prestador verificado.`);
    } catch {
      notify('Erro', 'Não foi possível salvar a análise.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao>
      <Texto negrito>
        {doc.nome} · {tituloDoc(doc.tipo)}
      </Texto>
      <Texto suave>Enviado {dataHora(doc.enviadoEm)}</Texto>
      {doc.cpf ? <Texto>CPF: {formatarCpf(doc.cpf)}</Texto> : null}
      <TelefoneAdmin uid={doc.uid} />
      {doc.veiculo ? (
        <Texto>
          Carro: {textoVeiculo(doc.veiculo)} · placa {formatarPlaca(doc.veiculo.placa)} (confira no CRLV)
        </Texto>
      ) : null}
      {(doc.tipo === 'selfie' || doc.tipo === 'identidade') && <ComparacaoRosto uid={doc.uid} />}
      <Botao titulo="Ver imagem" variante="secundario" onPress={onVer} />
      {proprio ? (
        <Texto suave>Seus próprios documentos são analisados por outro admin.</Texto>
      ) : (
        <View style={{ gap: 8 }}>
          <Campo rotulo="Motivo (se recusar)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: foto ilegível" />
          <Linha>
            <View style={{ flex: 1 }}>
              <Botao titulo="Recusar" variante="perigo" carregando={ocupado} onPress={() => decidir(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Botao titulo="Aprovar" carregando={ocupado} onPress={() => decidir(true)} />
            </View>
          </Linha>
        </View>
      )}
    </Cartao>
  );
}

/** Selo da comparação facial automática (selfie × documento). Ajuda a decisão; não substitui o olho do admin. */
function ComparacaoRosto({ uid }: { uid: string }) {
  const r = useWatch(watchRosto, [uid]);
  if (r === undefined) return null;
  if (r === null) return <Texto suave>Comparação facial: aguardando selfie e documento com foto.</Texto>;
  const s = SITUACAO_ROSTO[r.situacao] ?? SITUACAO_ROSTO.erro;
  return (
    <View style={{ borderLeftWidth: 4, borderLeftColor: s.cor, paddingLeft: 10, gap: 2 }}>
      <Text style={{ color: s.cor, fontWeight: '700' }}>
        {s.rotulo}
        {r.similaridade != null ? ` · ${r.similaridade.toFixed(0)}%` : ''}
      </Text>
      {r.rostosNaSelfie != null && r.rostosNaSelfie < 2 && r.situacao !== 'sem_rosto' ? (
        <Texto suave>Só {r.rostosNaSelfie} rosto na selfie: confira se o documento aparece na foto.</Texto>
      ) : null}
      {r.comparadoEm ? <Texto suave>Comparado {dataHora(r.comparadoEm)}</Texto> : null}
    </View>
  );
}

/**
 * Telefone do usuário (contacts/{uid}): só a equipe vê, para validar o cadastro.
 * Não aparece para prestadores, lojas nem tutores — o contato entre eles é pelo chat.
 */
function TelefoneAdmin({ uid }: { uid: string }) {
  const [tel, setTel] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    getDoc(doc(db, 'contacts', uid))
      .then((d) => vivo && setTel((d.data()?.telefone as string | undefined) || null))
      .catch(() => vivo && setTel(null));
    return () => {
      vivo = false;
    };
  }, [uid]);
  if (tel === undefined) return null;
  if (!tel) return <Texto suave>📵 Sem telefone cadastrado</Texto>;
  return (
    <Pressable onPress={() => Linking.openURL(`tel:${tel.replace(/[^\d+]/g, '')}`)} accessibilityRole="link" hitSlop={6}>
      <Text style={{ color: '#2F6FDB', fontWeight: '700' }}>📞 {tel}</Text>
    </Pressable>
  );
}
