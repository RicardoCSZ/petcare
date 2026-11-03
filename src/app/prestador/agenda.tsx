import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Calendario, MESES } from '@/components/calendario';
import { tituloPedido } from '@/components/cartao-pedido';
import { EditorSemana } from '@/components/editor-semana';
import { Botao, Carregando, Cartao, Erro, Subtitulo, Tela, Texto, cores } from '@/components/ui';
import { SeloStatus } from '@/components/visual';
import { useAuth } from '@/context/AuthContext';
import { DIAS_SEMANA, agendaPadrao, dataISO, resumoAgenda } from '@/lib/agenda';
import { salvarPerfil, watchPedidosPrestador } from '@/lib/api';
import { ativo, hora } from '@/lib/format';
import { useWatch } from '@/lib/hooks';
import { notify } from '@/lib/notify';
import type { Agenda, DiaSemana } from '@/lib/types';

const ORDEM: DiaSemana[] = ['1', '2', '3', '4', '5', '6', '0']; // segunda primeiro
const minutos = (hhmm: string) => hhmm.split(':').map(Number).reduce((h, m) => h * 60 + m);

/** Agenda do prestador: dias e horários de atendimento, folgas e serviços marcados. */
export default function AgendaPrestador() {
  const { user, perfil } = useAuth();
  const pedidos = useWatch(watchPedidosPrestador, user ? [user.uid] : null);
  const [agenda, setAgenda] = useState<Agenda>(perfil?.agenda ?? agendaPadrao);
  const [alterado, setAlterado] = useState(!perfil?.agenda); // sem agenda salva: o padrão ainda precisa ser salvo
  const [dia, setDia] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [salvando, setSalvando] = useState(false);

  // Perfil chegou depois (ex.: recarregou a página): usa a agenda salva.
  useEffect(() => {
    if (perfil?.agenda && !alterado) setAgenda(perfil.agenda);
  }, [perfil?.agenda, alterado]);

  if (!pedidos || !user) return <Carregando />;

  const mudar = (fn: (a: Agenda) => Agenda) => {
    setAgenda(fn);
    setAlterado(true);
  };

  const ativos = pedidos.filter((p) => ativo(p.status) && p.status !== 'aguardando');
  const pendentes = pedidos.filter((p) => p.status === 'aguardando');
  const diasComServico = [...new Set([...ativos, ...pendentes].map((p) => dataISO(p.agendadoPara.toDate())))];
  const doDia = [...ativos, ...pendentes]
    .filter((p) => dataISO(p.agendadoPara.toDate()) === dataISO(dia))
    .sort((a, b) => a.agendadoPara.toMillis() - b.agendadoPara.toMillis());
  const folga = agenda.bloqueios.includes(dataISO(dia));
  const faixaDoDia = agenda.semana[String(dia.getDay()) as DiaSemana];

  async function salvar() {
    for (const d of ORDEM) {
      const f = agenda.semana[d];
      if (f && minutos(f.fim) <= minutos(f.inicio)) {
        return notify('Horário inválido', `${DIAS_SEMANA[Number(d)]}: o fim precisa ser depois do início.`);
      }
    }
    setSalvando(true);
    try {
      // Folgas no passado não servem mais: limpa ao salvar.
      const hoje = dataISO(new Date());
      await salvarPerfil(user!.uid, { agenda: { ...agenda, bloqueios: agenda.bloqueios.filter((b) => b >= hoje).sort() } });
      setAlterado(false);
      notify('Agenda salva', 'Tutores só conseguem marcar nos seus horários livres.');
    } catch {
      notify('Erro', 'Não foi possível salvar a agenda.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela rodape={alterado ? <Botao titulo="Salvar agenda" carregando={salvando} onPress={salvar} /> : undefined}>
      <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="calendar" size={28} color={cores.primaria} />
        <View style={{ flex: 1 }}>
          <Texto negrito>Você atende</Texto>
          <Texto suave tamanho={13}>
            {resumoAgenda(agenda)}
          </Texto>
        </View>
      </Cartao>

      <Subtitulo>Dias e horários</Subtitulo>
      <EditorSemana semana={agenda.semana} onChange={(fn) => mudar((a) => ({ ...a, semana: fn(a.semana) }))} />

      <Subtitulo>Folgas e serviços marcados</Subtitulo>
      <Calendario valor={dia} onChange={setDia} folgas={agenda.bloqueios} pontos={diasComServico} />
      <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
        <Legenda cor={cores.primaria} texto="Com serviço" ponto />
        <Legenda cor={cores.perigo} texto="Folga" />
      </View>

      <Cartao style={{ gap: 10 }}>
        <Texto negrito>
          {String(dia.getDate()).padStart(2, '0')} de {MESES[dia.getMonth()].toLowerCase()} ·{' '}
          {folga ? 'Folga' : faixaDoDia ? `${faixaDoDia.inicio} – ${faixaDoDia.fim}` : 'Não atende'}
        </Texto>
        {doDia.length === 0 ? (
          <Texto suave>Nenhum serviço marcado.</Texto>
        ) : (
          doDia.map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/pedido/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontWeight: '700', color: cores.texto, width: 48 }}>{hora(p.agendadoPara)}</Text>
              <Text style={{ flex: 1, color: cores.texto }} numberOfLines={1}>
                {tituloPedido(p)}
              </Text>
              <SeloStatus status={p.status} />
            </Pressable>
          ))
        )}
        {folga && doDia.length > 0 && <Erro>Há serviço marcado neste dia de folga. Combine com o tutor ou recuse.</Erro>}
        <Botao
          titulo={folga ? 'Liberar este dia' : 'Marcar folga neste dia'}
          variante={folga ? 'secundario' : 'claro'}
          icone={<Ionicons name={folga ? 'checkmark-circle-outline' : 'close-circle-outline'} size={18} color={folga ? cores.primaria : cores.perigo} />}
          onPress={() =>
            mudar((a) => ({
              ...a,
              bloqueios: folga ? a.bloqueios.filter((b) => b !== dataISO(dia)) : [...a.bloqueios, dataISO(dia)],
            }))
          }
        />
      </Cartao>

    </Tela>
  );
}

function Legenda({ cor, texto, ponto }: { cor: string; texto: string; ponto?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={ponto ? { width: 6, height: 6, borderRadius: 3, backgroundColor: cor } : { width: 12, height: 12, borderRadius: 6, backgroundColor: cores.perigoClaro, borderWidth: 1, borderColor: cor }} />
      <Text style={{ fontSize: 12, color: cores.textoSuave }}>{texto}</Text>
    </View>
  );
}
