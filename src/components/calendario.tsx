import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { cores } from './ui';

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Calendário do mês (como no CareLink). Dias passados ficam desabilitados.
 * `folgas` (AAAA-MM-DD) aparecem riscadas em vermelho; `pontos` ganham um ponto (ex.: dia com serviço).
 */
export function Calendario({
  valor,
  onChange,
  folgas = [],
  pontos = [],
}: {
  valor: Date | null;
  onChange: (dia: Date) => void;
  folgas?: string[];
  pontos?: string[];
}) {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const [mes, setMes] = useState(() => {
    const d = valor ?? hoje;
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const primeiroDiaSemana = mes.getDay();
  const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const celulas: (Date | null)[] = [
    ...Array.from({ length: primeiroDiaSemana }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1)),
  ];
  while (celulas.length % 7) celulas.push(null);

  const podeVoltar = mes > new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const mudarMes = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));

  return (
    <View style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: cores.borda, borderRadius: 16, padding: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Pressable onPress={() => podeVoltar && mudarMes(-1)} hitSlop={10} style={{ opacity: podeVoltar ? 1 : 0.3 }} accessibilityLabel="Mês anterior">
          <Ionicons name="chevron-back" size={20} color={cores.textoSuave} />
        </Pressable>
        <Text style={{ fontWeight: '700', color: cores.texto }}>
          {MESES[mes.getMonth()]} {mes.getFullYear()}
        </Text>
        <Pressable onPress={() => mudarMes(1)} hitSlop={10} accessibilityLabel="Próximo mês">
          <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {SEMANA.map((s, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: cores.textoSuave, marginBottom: 6 }}>
            {s}
          </Text>
        ))}
      </View>
      {Array.from({ length: celulas.length / 7 }, (_, linha) => (
        <View key={linha} style={{ flexDirection: 'row' }}>
          {celulas.slice(linha * 7, linha * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 38 }} />;
            const passado = d < hoje;
            const selecionado = !!valor && mesmoDia(d, valor);
            const ehHoje = mesmoDia(d, hoje);
            const folga = folgas.includes(iso(d));
            const ponto = pontos.includes(iso(d));
            return (
              <Pressable key={i} disabled={passado} onPress={() => onChange(d)} style={{ flex: 1, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selecionado ? cores.primaria : folga ? cores.perigoClaro : 'transparent',
                    borderWidth: ehHoje && !selecionado ? 1 : 0,
                    borderColor: cores.primaria,
                  }}>
                  <Text
                    style={{
                      fontSize: 13,
                      color: selecionado ? '#fff' : passado ? '#C9CED6' : folga ? cores.perigo : cores.texto,
                      fontWeight: selecionado ? '700' : '400',
                      textDecorationLine: folga && !selecionado ? 'line-through' : 'none',
                    }}>
                    {d.getDate()}
                  </Text>
                </View>
                {ponto && !passado ? (
                  <View style={{ position: 'absolute', bottom: 1, width: 5, height: 5, borderRadius: 3, backgroundColor: selecionado ? cores.primariaEscura : cores.primaria }} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
