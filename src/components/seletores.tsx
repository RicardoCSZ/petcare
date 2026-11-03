import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { watchMeusPets } from '@/lib/api';
import { enderecoTexto, enderecoVazio, validarEndereco, type Endereco } from '@/lib/cep';
import { useWatch } from '@/lib/hooks';

import { Calendario, MESES } from './calendario';
import { CamposEndereco } from './campos-endereco';
import { SeletorHora } from './seletor-hora';
import { MAX_PETS } from '@/lib/format';
import { Botao, Rotulo, Texto, cores } from './ui';
import { FotoPet } from './visual';

const pad = (n: number) => String(n).padStart(2, '0');
const ANTECEDENCIA_MIN = 30;

/** Primeiro horário possível: agora + 30 min, arredondado para o próximo quarto de hora. */
function primeiroHorario() {
  const d = new Date(Date.now() + ANTECEDENCIA_MIN * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return d;
}

/**
 * Tela 6, "Quando?": calendário do mês + horário de início (como no CareLink) e o término
 * calculado pela duração. Horário no passado (ou com menos de 30 min) devolve null.
 */
export function SeletorDataHora({
  valor,
  onChange,
  duracaoMin = 60,
  hospedagem = false,
}: {
  valor: Date | null;
  onChange: (d: Date | null) => void;
  duracaoMin?: number;
  /** Vários dias: mostra entrada e saída em vez de "das … às …". */
  hospedagem?: boolean;
}) {
  const [dia, setDia] = useState<Date>(() => {
    const d = new Date(valor ?? primeiroHorario());
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [hora, setHora] = useState(() => {
    const d = valor ?? primeiroHorario();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });

  const inicio = new Date(dia);
  const [h, m] = hora.split(':').map(Number);
  inicio.setHours(h, m, 0, 0);
  const fim = new Date(inicio.getTime() + duracaoMin * 60_000);
  const cedoDemais = inicio.getTime() < Date.now() + (ANTECEDENCIA_MIN - 1) * 60_000;
  const tempo = inicio.getTime();

  useEffect(() => {
    onChange(cedoDemais ? null : new Date(tempo));
  }, [tempo, cedoDemais, onChange]);

  const fmt = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const diaTexto = `${d2(dia)} de ${MESES[dia.getMonth()].toLowerCase()}`;

  return (
    <View style={{ gap: 10 }}>
      <Rotulo>{hospedagem ? 'Dia da entrada' : 'Quando?'}</Rotulo>
      <Calendario valor={dia} onChange={setDia} />
      <Rotulo>{hospedagem ? 'Horário da entrada' : 'Horário de início'}</Rotulo>
      <SeletorHora valor={hora} onChange={setHora} />
      {cedoDemais ? (
        <Text style={{ color: cores.perigo, textAlign: 'center', fontSize: 13 }}>
          Esse horário já passou. Escolha com pelo menos {ANTECEDENCIA_MIN} min de antecedência.
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name="time-outline" size={16} color={cores.primaria} />
          {hospedagem ? (
            <Text style={{ color: cores.texto, textAlign: 'center' }}>
              Entrada {diaTexto} às <Text style={{ fontWeight: '700' }}>{fmt(inicio)}</Text> · saída{' '}
              <Text style={{ fontWeight: '700' }}>
                {d2(fim)}/{pad(fim.getMonth() + 1)} às {fmt(fim)}
              </Text>
            </Text>
          ) : (
            <Text style={{ color: cores.texto }}>
              {diaTexto}, das <Text style={{ fontWeight: '700' }}>{fmt(inicio)}</Text> às{' '}
              <Text style={{ fontWeight: '700' }}>{fmt(fim)}</Text>
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const d2 = (d: Date) => pad(d.getDate());
/** "Minha localização" (endereço do cadastro) com opção de usar outro endereço, pelo CEP, só neste pedido. */
export function CampoEndereco({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const { contato } = useAuth();
  const [editando, setEditando] = useState(!contato?.endereco);
  const [outro, setOutro] = useState<Endereco>(enderecoVazio);

  // Só repassa o endereço quando está completo (CEP, rua e número); senão o formulário pede.
  useEffect(() => {
    if (editando) onChange(validarEndereco(outro, true) ? '' : enderecoTexto(outro));
  }, [editando, outro, onChange]);

  return (
    <View style={{ gap: 6 }}>
      <Rotulo>Endereço</Rotulo>
      {editando ? (
        <>
          <CamposEndereco valor={outro} onChange={setOutro} completo />
          {contato?.endereco ? (
            <Pressable
              onPress={() => {
                setEditando(false);
                onChange(contato.endereco ?? '');
              }}
              hitSlop={8}>
              <Text style={{ color: cores.primaria, fontWeight: '700' }}>Usar meu endereço do cadastro</Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 14 }}>
          <Ionicons name="location-outline" size={20} color={cores.textoSuave} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: cores.texto, fontWeight: '600' }}>Minha localização</Text>
            <Text style={{ color: cores.textoSuave, fontSize: 13 }} numberOfLines={1}>
              {valor}
            </Text>
          </View>
          <Pressable onPress={() => setEditando(true)} hitSlop={8}>
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Alterar</Text>
          </Pressable>
        </View>
      )}
      <Texto suave tamanho={12}>
        Só é mostrado ao prestador depois que ele aceitar.
      </Texto>
    </View>
  );
}

/** Escolha do pet; seleciona o primeiro automaticamente. */
export function SeletorPet({
  valor,
  onChange,
  outros,
  onOutros,
}: {
  valor?: string;
  onChange: (id: string) => void;
  /** Com estes dois, permite escolher até MAX_PETS (o primeiro é o principal). */
  outros?: string[];
  onOutros?: (ids: string[]) => void;
}) {
  const varios = !!onOutros;
  const escolhidos = [valor, ...(outros ?? [])].filter(Boolean) as string[];

  function tocar(id: string) {
    if (!varios) return onChange(id);
    if (escolhidos.includes(id)) {
      if (escolhidos.length === 1) return; // pelo menos um
      const resto = escolhidos.filter((x) => x !== id);
      onChange(resto[0]);
      onOutros!(resto.slice(1));
    } else if (escolhidos.length < MAX_PETS) {
      onOutros!([...(outros ?? []), id]);
    }
  }
  const { user } = useAuth();
  const pets = useWatch(watchMeusPets, user ? [user.uid] : null);

  // Sem escolha (ou o pet escolhido não existe mais, ex.: repetir pedido de pet excluído): pega o primeiro.
  useEffect(() => {
    if (pets?.[0] && (!valor || !pets.some((p) => p.id === valor))) onChange(pets[0].id);
  }, [pets, valor, onChange]);

  if (!pets) return <Texto suave>Carregando pets…</Texto>;
  if (pets.length === 0) {
    return <Botao titulo="Cadastre um pet primeiro" variante="secundario" onPress={() => router.push('/pet/novo')} />;
  }
  return (
    <View style={{ gap: 10 }}>
      <Rotulo>{varios && pets.length > 1 ? `Quais pets? (até ${MAX_PETS})` : 'Qual pet?'}</Rotulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {pets.map((p) => {
          const ativo = escolhidos.includes(p.id);
          return (
            <Pressable
              key={p.id}
              onPress={() => tocar(p.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                padding: 6,
                paddingRight: 14,
                borderRadius: 999,
                borderWidth: 2,
                borderColor: ativo ? cores.primaria : cores.borda,
                backgroundColor: ativo ? cores.primariaClara : '#fff',
              }}>
              <FotoPet foto={p.foto} especie={p.especie} tamanho={32} />
              <Text style={{ fontWeight: '700', color: cores.texto }}>{p.nome}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
