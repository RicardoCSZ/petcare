import { Ionicons } from '@expo/vector-icons';
import { Pressable, Switch, Text, View } from 'react-native';

import { DIAS_SEMANA, SEMANAS_MAX, datasDaSerie, resumoSerie } from '@/lib/serie';

import { Cartao, ChipsMulti, Rotulo, Texto, cores } from './ui';

export interface Recorrencia {
  ativa: boolean;
  dias: number[];
  semanas: number;
}

/** "Repetir toda semana": dias da semana + por quantas semanas, com o resumo das datas. */
export function SeletorRecorrencia({ valor, onChange, inicio }: { valor: Recorrencia; onChange: (r: Recorrencia) => void; inicio: Date | null }) {
  const diaInicio = inicio?.getDay();
  // O dia escolhido no calendário sempre entra.
  const dias = diaInicio != null && !valor.dias.includes(diaInicio) ? [...valor.dias, diaInicio] : valor.dias;
  const datas = inicio && valor.ativa ? datasDaSerie(inicio, dias, valor.semanas) : [];

  const passo = (d: number) => onChange({ ...valor, semanas: Math.min(SEMANAS_MAX, Math.max(1, valor.semanas + d)) });
  const botao = (icone: 'remove' | 'add', d: number, desativado: boolean) => (
    <Pressable
      onPress={() => passo(d)}
      disabled={desativado}
      accessibilityLabel={d > 0 ? 'Mais uma semana' : 'Menos uma semana'}
      style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: cores.borda, alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <Ionicons name={icone} size={18} color={cores.texto} />
    </Pressable>
  );

  return (
    <Cartao style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name="repeat" size={22} color={cores.primaria} />
        <View style={{ flex: 1 }}>
          <Texto negrito>Repetir toda semana</Texto>
          <Texto suave tamanho={13}>
            Passeio fixo, ex.: seg a sex às 18h
          </Texto>
        </View>
        <Switch
          value={valor.ativa}
          onValueChange={(ativa) => onChange({ ...valor, ativa, dias: dias.length ? dias : diaInicio != null ? [diaInicio] : [] })}
          trackColor={{ true: cores.primaria }}
        />
      </View>

      {valor.ativa && (
        <>
          <Rotulo>Dias da semana</Rotulo>
          <ChipsMulti
            valor={dias.map(String)}
            onChange={(d) => onChange({ ...valor, dias: d.map(Number) })}
            opcoes={DIAS_SEMANA.map((d) => ({ valor: String(d.valor), rotulo: d.rotulo }))}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Rotulo>Por</Rotulo>
            {botao('remove', -1, valor.semanas <= 1)}
            <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto, minWidth: 90, textAlign: 'center' }}>
              {valor.semanas} semana{valor.semanas > 1 ? 's' : ''}
            </Text>
            {botao('add', 1, valor.semanas >= SEMANAS_MAX)}
          </View>
          {inicio ? (
            <Texto cor={cores.primaria} negrito>
              {resumoSerie(datas)}
            </Texto>
          ) : (
            <Texto suave>Escolha a data e o horário do primeiro passeio.</Texto>
          )}
          <Texto suave tamanho={13}>
            O prestador recebe todos de uma vez e pode aceitar a série inteira. Você pode cancelar os próximos quando quiser.
          </Texto>
        </>
      )}
    </Cartao>
  );
}
