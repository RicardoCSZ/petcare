import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';

import { Avatar, Botao, Campo, Cartao, Erro, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  MAX_MEMBROS,
  apagarConvite,
  convitesAtivos,
  criarConvite,
  entrarNaFamilia,
  getConvite,
  removerMembro,
  sairDaFamilia,
  useFamiliaQueAcompanho,
  watchMembros,
  type ConviteFamilia,
} from '@/lib/familia';
import { useWatch } from '@/lib/hooks';
import { confirm, notify } from '@/lib/notify';
import { tokenDoAparelho } from '@/lib/push';

const primeiro = (nome?: string) => (nome ?? '').split(' ')[0];

const validade = (c: ConviteFamilia) =>
  c.expiraEm.toDate().toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Família: convidar co-tutores para acompanhar os pets, ou acompanhar os pets de outro tutor. */
export default function Familia() {
  const { user, perfil } = useAuth();
  const membros = useWatch(watchMembros, user ? [user.uid] : null);
  const { donoId, dono } = useFamiliaQueAcompanho(perfil);
  const [convites, setConvites] = useState<ConviteFamilia[]>([]);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'convite' | 'entrar' | 'sair' | null>(null);

  const uid = user?.uid;
  useEffect(() => {
    if (uid)
      convitesAtivos(uid)
        .then(setConvites)
        .catch(() => {});
  }, [uid]);

  if (!user || !perfil) return null;
  const cheia = (membros?.length ?? 0) >= MAX_MEMBROS;

  async function convidar() {
    setOcupado('convite');
    try {
      const c = await criarConvite(perfil!);
      setConvites((l) => [c, ...l]);
      void compartilhar(c);
    } catch {
      notify('Erro', 'Não foi possível criar o convite.');
    } finally {
      setOcupado(null);
    }
  }

  async function compartilhar(c: ConviteFamilia) {
    const texto = `${primeiro(perfil!.nome)} convidou você para acompanhar os pets no Petrilha. No app, abra Perfil > Família e digite o código ${c.codigo} (vale até ${validade(c)}).`;
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(texto);
      notify('Convite copiado', 'Cole e envie para o familiar.');
      return;
    }
    await Share.share({ message: texto }).catch(() => {});
  }

  async function cancelarConvite(c: ConviteFamilia) {
    await apagarConvite(c.codigo).catch(() => {});
    setConvites((l) => l.filter((x) => x.codigo !== c.codigo));
  }

  async function remover(id: string, nome: string) {
    if (!(await confirm('Tirar da família', `${primeiro(nome)} deixa de acompanhar seus pets e de receber os avisos.`, 'Tirar'))) return;
    await removerMembro(user!.uid, id).catch(() => notify('Erro', 'Não foi possível tirar.'));
  }

  async function entrar() {
    setErro('');
    const c = codigo.trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(c)) return setErro('O código tem 6 letras e números.');
    setOcupado('entrar');
    try {
      const convite = await getConvite(c);
      if (!convite) return setErro('Código inválido ou vencido. Peça um novo.');
      if (convite.donoId === user!.uid) return setErro('Este convite é seu. Envie para um familiar.');
      if (donoId && !(await confirm('Trocar de família', `Você deixa de acompanhar os pets de ${primeiro(dono?.nome)}. Continuar?`, 'Continuar'))) return;
      await entrarNaFamilia(perfil!, convite, tokenDoAparelho());
      setCodigo('');
      notify('Pronto', `Agora você acompanha os pets de ${primeiro(convite.donoNome)}. Eles aparecem no seu início.`);
    } catch {
      setErro('Não foi possível entrar. Confira o código.');
    } finally {
      setOcupado(null);
    }
  }

  async function sair() {
    if (!donoId || !(await confirm('Sair da família', `Você deixa de acompanhar os pets de ${primeiro(dono?.nome)}.`, 'Sair'))) return;
    setOcupado('sair');
    await sairDaFamilia(user!.uid, donoId).catch(() => notify('Erro', 'Não foi possível sair.'));
    setOcupado(null);
  }

  return (
    <Tela>
      <Cartao style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: cores.primariaClara,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="people" size={20} color={cores.primaria} />
          </View>
          <View style={{ flex: 1 }}>
            <Subtitulo>Quem acompanha seus pets</Subtitulo>
            <Texto suave tamanho={13}>
              Co-tutores veem os pets, os pedidos, o diário, as fotos e o passeio ao vivo, e recebem os avisos. Não pedem, não cancelam e não conversam com o
              prestador.
            </Texto>
          </View>
        </View>

        {(membros ?? []).map((m) => (
          <View
            key={m.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: cores.borda,
              paddingTop: 10,
            }}
          >
            <Avatar foto={m.foto} nome={m.nome} tamanho={40} />
            <View style={{ flex: 1 }}>
              <Texto negrito>{m.nome}</Texto>
              {m.entrouEm && (
                <Texto suave tamanho={12}>
                  Desde {m.entrouEm.toDate().toLocaleDateString('pt-BR')}
                </Texto>
              )}
            </View>
            <Pressable onPress={() => remover(m.id, m.nome)} accessibilityLabel={`Tirar ${m.nome} da família`} hitSlop={8}>
              <Ionicons name="close-circle-outline" size={24} color={cores.perigo} />
            </Pressable>
          </View>
        ))}
        {membros?.length === 0 && <Texto suave>Ninguém ainda.</Texto>}

        {convites.map((c) => (
          <View
            key={c.codigo}
            style={{
              backgroundColor: cores.primariaClara,
              borderRadius: 14,
              padding: 12,
              gap: 6,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: cores.textoSuave,
              }}
            >
              CÓDIGO DE CONVITE
            </Text>
            <Text
              selectable
              style={{
                fontSize: 30,
                fontWeight: '800',
                letterSpacing: 6,
                color: cores.primaria,
              }}
            >
              {c.codigo}
            </Text>
            <Texto suave tamanho={12}>
              Vale até {validade(c)}. Quem tiver o código entra na família.
            </Texto>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
              <Text onPress={() => compartilhar(c)} style={{ color: cores.primaria, fontWeight: '700' }}>
                {Platform.OS === 'web' ? 'Copiar convite' : 'Compartilhar'}
              </Text>
              <Text onPress={() => cancelarConvite(c)} style={{ color: cores.perigo, fontWeight: '700' }}>
                Cancelar código
              </Text>
            </View>
          </View>
        ))}

        <Botao
          titulo={cheia ? `Limite de ${MAX_MEMBROS} co-tutores` : 'Convidar familiar'}
          icone={<Ionicons name="person-add-outline" size={18} color="#fff" />}
          desabilitado={cheia}
          carregando={ocupado === 'convite'}
          onPress={convidar}
        />
      </Cartao>

      <Cartao style={{ gap: 10 }}>
        <Subtitulo>Acompanhar os pets de outra pessoa</Subtitulo>
        {donoId ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar foto={dono?.foto} nome={dono?.nome} tamanho={40} />
              <View style={{ flex: 1 }}>
                <Texto negrito>{dono?.nome ?? '...'}</Texto>
                <Texto suave tamanho={13}>
                  Você acompanha os pets e os pedidos. Eles aparecem no seu início.
                </Texto>
              </View>
            </View>
            <Botao titulo="Sair desta família" variante="perigoContorno" carregando={ocupado === 'sair'} onPress={sair} />
          </>
        ) : (
          <Texto suave tamanho={13}>
            Recebeu um código de um familiar? Digite aqui para acompanhar os pets dele.
          </Texto>
        )}
        <Campo
          value={codigo}
          onChangeText={(t) => setCodigo(t.toUpperCase())}
          placeholder="Código de 6 letras"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          icone="key-outline"
        />
        {erro ? <Erro>{erro}</Erro> : null}
        <Botao titulo={donoId ? 'Entrar em outra família' : 'Entrar na família'} variante="secundario" carregando={ocupado === 'entrar'} onPress={entrar} />
      </Cartao>
    </Tela>
  );
}
