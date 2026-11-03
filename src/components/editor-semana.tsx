import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, Switch, Text, View } from 'react-native';

import { DIAS_SEMANA } from '@/lib/agenda';
import type { Agenda, DiaSemana } from '@/lib/types';

import { SeletorHora } from './seletor-hora';
import { Botao, Cartao, Erro, Subtitulo, Texto, cores } from './ui';

type Semana = Agenda['semana'];
type Faixa = { inicio: string; fim: string };

const ORDEM: DiaSemana[] = ['1', '2', '3', '4', '5', '6', '0']; // segunda primeiro
const minutos = (hhmm: string) => hhmm.split(':').map(Number).reduce((h, m) => h * 60 + m);

/** Dias da semana com liga/desliga e horário de início e fim (agenda do prestador e horário da loja). */
export function EditorSemana({
  semana,
  onChange,
  textoFechado = 'Não atende',
}: {
  semana: Semana;
  onChange: (fn: (s: Semana) => Semana) => void;
  textoFechado?: string;
}) {
  const [editando, setEditando] = useState<DiaSemana | null>(null);

  return (
    <>
      <Cartao style={{ paddingVertical: 4, gap: 0 }}>
        {ORDEM.map((d, i) => {
          const f = semana[d];
          return (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: cores.borda, gap: 10 }}>
              <Switch
                value={!!f}
                onValueChange={(v) => onChange((s) => ({ ...s, [d]: v ? { inicio: '08:00', fim: '18:00' } : null }))}
                trackColor={{ true: cores.primaria }}
                accessibilityLabel={`Aberto ${DIAS_SEMANA[Number(d)]}`}
              />
              <Text style={{ width: 70, fontWeight: '600', color: f ? cores.texto : cores.textoSuave }}>{DIAS_SEMANA[Number(d)]}</Text>
              {f ? (
                <Pressable
                  onPress={() => setEditando(d)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}
                  accessibilityLabel={`Editar horário de ${DIAS_SEMANA[Number(d)]}`}>
                  <Text style={{ color: cores.primaria, fontWeight: '700' }}>
                    {f.inicio} – {f.fim}
                  </Text>
                  <Ionicons name="create-outline" size={16} color={cores.primaria} />
                </Pressable>
              ) : (
                <Text style={{ flex: 1, textAlign: 'right', color: cores.textoSuave }}>{textoFechado}</Text>
              )}
            </View>
          );
        })}
      </Cartao>

      <EditarHorario
        // Remonta a cada dia aberto: o estado começa com o horário daquele dia.
        key={editando ?? 'fechado'}
        dia={editando}
        faixa={editando ? semana[editando] : null}
        onFechar={() => setEditando(null)}
        onSalvar={(faixa, todosDiasUteis) => {
          onChange((s) => {
            const nova = { ...s };
            const dias: DiaSemana[] = todosDiasUteis ? ['1', '2', '3', '4', '5'] : [editando!];
            for (const d of dias) if (nova[d] || d === editando) nova[d] = faixa;
            return nova;
          });
          setEditando(null);
        }}
      />
    </>
  );
}

/** Modal com início e fim do dia (seletor de hora do CareLink). */
function EditarHorario({
  dia,
  faixa,
  onFechar,
  onSalvar,
}: {
  dia: DiaSemana | null;
  faixa: Faixa | null;
  onFechar: () => void;
  onSalvar: (faixa: Faixa, todosDiasUteis: boolean) => void;
}) {
  const [inicio, setInicio] = useState(faixa?.inicio ?? '08:00');
  const [fim, setFim] = useState(faixa?.fim ?? '18:00');
  const [replicar, setReplicar] = useState(false);

  const invalido = minutos(fim) <= minutos(inicio);
  const diaUtil = dia != null && dia !== '0' && dia !== '6';

  return (
    <Modal visible={dia != null} transparent animationType="fade" onRequestClose={onFechar}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }} onPress={onFechar}>
        <Pressable style={{ backgroundColor: '#fff', borderRadius: 18, padding: 20, gap: 14, maxWidth: 460, width: '100%', alignSelf: 'center' }} onPress={() => {}}>
          <Subtitulo>{dia != null ? DIAS_SEMANA[Number(dia)] : ''}</Subtitulo>
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Texto suave>Início</Texto>
              <SeletorHora valor={inicio} onChange={setInicio} passoMinutos={30} />
            </View>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Texto suave>Fim</Texto>
              <SeletorHora valor={fim} onChange={setFim} passoMinutos={30} />
            </View>
          </View>
          {invalido && <Erro>O fim precisa ser depois do início.</Erro>}
          {diaUtil && (
            <Pressable onPress={() => setReplicar((r) => !r)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name={replicar ? 'checkbox' : 'square-outline'} size={22} color={cores.primaria} />
              <Texto>Usar este horário de segunda a sexta</Texto>
            </Pressable>
          )}
          <Botao titulo="Aplicar" desabilitado={invalido} onPress={() => onSalvar({ inicio, fim }, replicar)} />
          <Botao titulo="Cancelar" variante="claro" onPress={onFechar} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
