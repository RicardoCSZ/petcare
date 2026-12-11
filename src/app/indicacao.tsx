import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';

import { Botao, Campo, Cartao, Erro, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import {
  DIAS_DESTAQUE,
  POR_DESTAQUE,
  PRAZO_DIAS,
  emDestaque,
  meuCodigo,
  paraResgatar,
  podeUsarCodigo,
  resgatarDestaque,
  usarCodigo,
  watchMeusIndicados,
  watchMinhaIndicacao,
} from '@/lib/indicacao';
import { notify } from '@/lib/notify';

const primeiro = (nome: string) => nome.split(' ')[0];

/** Indique e ganhe: meu código, quem eu indiquei e (conta nova) o código de quem me indicou. */
export default function Indicacao() {
  const { user, perfil } = useAuth();
  const indicados = useWatch(watchMeusIndicados, user ? [user.uid] : null) ?? [];
  const minha = useWatch(watchMinhaIndicacao, user ? [user.uid] : null);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [digitado, setDigitado] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'usar' | 'resgatar' | null>(null);
  const [agora] = useState(() => Date.now());

  const uid = user?.uid;
  useEffect(() => {
    if (perfil && uid) meuCodigo(perfil).then(setCodigo).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  if (!user || !perfil) return null;
  const prestador = perfil.papel === 'prestador';
  const validas = indicados.filter((i) => i.valida).length;
  const livres = paraResgatar(indicados);
  const destaque = emDestaque(perfil, agora);

  async function compartilhar() {
    if (!codigo) return;
    const texto = `Uso o Petrilha para cuidar do meu pet: passeio, hospedagem e transporte com gente avaliada. Baixe o app e, no cadastro, use meu código ${codigo} em Perfil > Indique e ganhe.`;
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(texto);
      notify('Convite copiado', 'Cole e envie para quem quiser indicar.');
    } else await Share.share({ message: texto }).catch(() => {});
  }

  async function usar() {
    setErro('');
    const c = digitado.trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(c)) return setErro('O código tem 6 letras e números.');
    setOcupado('usar');
    try {
      const dono = await usarCodigo(perfil!, c);
      setDigitado('');
      notify('Pronto', `Você foi indicado por ${primeiro(dono.nome)}.`);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setErro(code === 'indicacao/proprio' ? 'Este código é seu.' : code === 'indicacao/invalido' ? 'Código não encontrado.' : 'Não foi possível usar o código.');
    } finally {
      setOcupado(null);
    }
  }

  async function resgatar() {
    setOcupado('resgatar');
    try {
      const ate = await resgatarDestaque(perfil!, livres);
      notify('Destaque ativado ✨', `Você aparece primeiro na busca até ${ate.toDate().toLocaleDateString('pt-BR')}.`);
    } catch {
      notify('Erro', 'Não foi possível resgatar. Tente de novo.');
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Tela>
      <Cartao style={{ gap: 10, alignItems: 'center' }}>
        <Ionicons name="gift" size={36} color={cores.aviso} />
        <Subtitulo>Seu código</Subtitulo>
        <Text selectable style={{ fontSize: 32, fontWeight: '800', letterSpacing: 6, color: cores.primaria }}>
          {codigo ?? '······'}
        </Text>
        <Texto suave centro tamanho={13}>
          {prestador
            ? `Indique tutores e outros prestadores. A cada ${POR_DESTAQUE} indicações válidas, você ganha ${DIAS_DESTAQUE} dias de destaque: aparece primeiro na busca.`
            : 'Indique amigos tutores e prestadores. Vale quando o tutor conclui o primeiro serviço ou o prestador ganha o selo de verificado.'}
        </Texto>
        <View style={{ alignSelf: 'stretch' }}>
          <Botao
            titulo={Platform.OS === 'web' ? 'Copiar convite' : 'Compartilhar convite'}
            icone={<Ionicons name="share-social-outline" size={18} color="#fff" />}
            desabilitado={!codigo}
            onPress={compartilhar}
          />
        </View>
      </Cartao>

      {prestador && (
        <Cartao style={{ gap: 8 }}>
          <Subtitulo>Destaque na busca</Subtitulo>
          {destaque && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sparkles" size={16} color={cores.aviso} />
              <Texto negrito>Em destaque até {perfil.destaqueAte!.toDate().toLocaleDateString('pt-BR')}</Texto>
            </View>
          )}
          <Texto tamanho={14}>
            {livres.length} de {POR_DESTAQUE} indicações válidas para o próximo destaque.
          </Texto>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: cores.borda, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (livres.length / POR_DESTAQUE) * 100)}%`, height: '100%', backgroundColor: cores.aviso }} />
          </View>
          {livres.length >= POR_DESTAQUE && (
            <Botao titulo={`Resgatar ${DIAS_DESTAQUE} dias de destaque`} carregando={ocupado === 'resgatar'} onPress={resgatar} />
          )}
        </Cartao>
      )}

      <Cartao style={{ gap: 8 }}>
        <Subtitulo>
          Suas indicações ({validas} {validas === 1 ? 'válida' : 'válidas'})
        </Subtitulo>
        {indicados.length === 0 ? (
          <Texto suave>Ninguém ainda. Compartilhe seu código.</Texto>
        ) : (
          indicados.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: cores.borda }}>
              <Ionicons
                name={i.valida ? 'checkmark-circle' : 'time-outline'}
                size={22}
                color={i.valida ? cores.sucesso : cores.textoSuave}
              />
              <View style={{ flex: 1 }}>
                <Texto negrito>{i.indicadoNome}</Texto>
                <Texto suave tamanho={12}>
                  {i.indicadoPapel === 'prestador' ? 'Prestador' : 'Tutor'} ·{' '}
                  {i.resgatada ? 'usada no destaque' : i.valida ? 'válida' : i.indicadoPapel === 'prestador' ? 'aguardando o selo de verificado' : 'aguardando o primeiro serviço'}
                </Texto>
              </View>
            </View>
          ))
        )}
      </Cartao>

      <Cartao style={{ gap: 8 }}>
        <Subtitulo>Quem indicou você</Subtitulo>
        {minha ? (
          <Texto>
            {primeiro(minha.indicadorNome)} indicou você{minha.valida ? ' e a indicação já valeu. Obrigado!' : '.'}
          </Texto>
        ) : podeUsarCodigo(perfil, agora) ? (
          <>
            <Texto suave tamanho={13}>
              Alguém indicou o Petrilha para você? Digite o código (vale até {PRAZO_DIAS} dias depois do cadastro).
            </Texto>
            <Campo
              value={digitado}
              onChangeText={(t) => setDigitado(t.toUpperCase())}
              placeholder="Código de 6 letras"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              icone="key-outline"
            />
            {erro ? <Erro>{erro}</Erro> : null}
            <Botao titulo="Usar código" variante="secundario" carregando={ocupado === 'usar'} onPress={usar} />
          </>
        ) : (
          <Texto suave>O prazo para usar um código de indicação ({PRAZO_DIAS} dias depois do cadastro) já passou.</Texto>
        )}
      </Cartao>
    </Tela>
  );
}
