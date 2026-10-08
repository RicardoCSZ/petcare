import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { cores, raio } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');
const circular = (n: number, max: number) => ((n % max) + max) % max;

/**
 * Seletor "HH:MM" (como o TimeStepper do CareLink). Cada campo muda pelas setas, arrastando o
 * número para cima/baixo (toque), pela roda do mouse (web) ou digitando.
 */
export function SeletorHora({ valor, onChange, passoMinutos = 15 }: { valor: string; onChange: (hora: string) => void; passoMinutos?: number }) {
  const [h, m] = valor.split(':').map(Number);
  const definir = (hora: number, minuto: number) => onChange(`${pad(circular(hora, 24))}:${pad(circular(minuto, 60))}`);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Campo rotulo="hora" valor={h} max={23} onPasso={(d) => definir(h + d, m)} onDigitar={(n) => definir(n, m)} />
      <Text style={{ fontSize: 28, fontWeight: '700', color: cores.texto, marginTop: -4 }}>:</Text>
      <Campo
        rotulo="minuto"
        valor={m}
        max={59}
        onPasso={(d) => {
          // Encaixa na grade do passo, passando para a hora seguinte/anterior ao cruzar :00.
          const base = d > 0 ? Math.floor(m / passoMinutos) : Math.ceil(m / passoMinutos);
          const prox = (base + d) * passoMinutos;
          definir(h + Math.floor(prox / 60), prox);
        }}
        onDigitar={(n) => definir(h, n)}
      />
    </View>
  );
}

function Campo({
  rotulo,
  valor,
  max,
  onPasso,
  onDigitar,
}: {
  rotulo: string;
  valor: number;
  max: number;
  /** Muda `delta` passos (negativo = para baixo). */
  onPasso: (delta: number) => void;
  onDigitar: (n: number) => void;
}) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const onPassoRef = useRef(onPasso);
  useEffect(() => {
    onPassoRef.current = onPasso;
  });

  // Arrastar: cada 16 px na vertical é um passo (para cima = aumenta).
  const aplicado = useRef(0);
  // As refs só são lidas dentro dos callbacks do gesto, nunca durante o render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        aplicado.current = 0;
      },
      onPanResponderMove: (_, g) => {
        const passos = Math.trunc(-g.dy / 16);
        if (passos !== aplicado.current) {
          onPassoRef.current(passos - aplicado.current);
          aplicado.current = passos;
        }
      },
      // Segura o gesto mesmo que o ScrollView da página queira rolar.
      onPanResponderTerminationRequest: () => false,
    }),
  );

  // Roda do mouse na web; não passivo para a página não rolar junto.
  const caixa = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = caixa.current as unknown as HTMLElement | null;
    if (!el) return;
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY) onPassoRef.current(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', aoRolar, { passive: false });
    return () => el.removeEventListener('wheel', aoRolar);
  }, []);

  function confirmar() {
    if (rascunho !== null && rascunho !== '') onDigitar(Math.min(Number(rascunho), max));
    setRascunho(null);
  }

  return (
    <View ref={caixa} style={{ alignItems: 'center', gap: 4 }} {...pan.panHandlers}>
      <Seta icone="chevron-up" rotulo={`Aumentar ${rotulo}`} onPress={() => onPasso(1)} />
      <TextInput
        value={rascunho ?? pad(valor)}
        onFocus={() => setRascunho('')}
        onChangeText={(t) => {
          const d = t.replace(/\D/g, '').slice(0, 2);
          setRascunho(d);
          if (d.length === 2) {
            onDigitar(Math.min(Number(d), max));
            setRascunho(null);
          }
        }}
        onBlur={confirmar}
        onSubmitEditing={confirmar}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        accessibilityLabel={rotulo}
        style={
          {
            width: 64,
            height: 56,
            borderWidth: 1.5,
            borderColor: cores.primaria,
            borderRadius: raio.m,
            backgroundColor: '#fff',
            textAlign: 'center',
            fontSize: 26,
            fontWeight: '700',
            color: cores.texto,
            outlineStyle: 'none',
          } as object
        }
      />
      <Seta icone="chevron-down" rotulo={`Diminuir ${rotulo}`} onPress={() => onPasso(-1)} />
    </View>
  );
}

function Seta({ icone, rotulo, onPress }: { icone: 'chevron-up' | 'chevron-down'; rotulo: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 32,
        borderRadius: raio.p,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? cores.primariaClara : 'transparent',
      })}>
      <Ionicons name={icone} size={24} color={cores.primaria} />
    </Pressable>
  );
}
