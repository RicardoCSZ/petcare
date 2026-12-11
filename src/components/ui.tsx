import { Ionicons } from '@expo/vector-icons';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useMenuVisivel } from './contexto-menu';
import { LogoMarca } from './logo-marca';

export const cores = {
  // Marrom (cor de cachorro): terroso e acolhedor; o verde fica só para "sucesso".
  primaria: '#8B5A2B',
  primariaEscura: '#6B4220',
  primariaClara: '#F5ECE2',
  fundo: '#FAF7F4',
  cartao: '#FFFFFF',
  texto: '#1F2933',
  textoSuave: '#6B7280',
  borda: '#EAE3DC',
  sucesso: '#1E9E6A',
  perigo: '#E5484D',
  perigoClaro: '#FDECEC',
  aviso: '#E8890C',
  avisoClaro: '#FDF3E3',
  azul: '#2F6FDB',
  azulClaro: '#E7EFFC',
  roxo: '#7C4DDB',
  roxoClaro: '#F0EAFC',
  estrela: '#F5B301',
};

export const raio = { p: 8, m: 12, g: 16, xg: 24 };

export type NomeIcone = ComponentProps<typeof Ionicons>['name'];

export function Icone({ nome, tamanho = 20, cor = cores.texto }: { nome: NomeIcone; tamanho?: number; cor?: string }) {
  return <Ionicons name={nome} size={tamanho} color={cor} />;
}

/**
 * Para o KeyboardAvoidingView: altura do cabeçalho da tela (0 se não tiver). No Android o app é
 * edge-to-edge, a janela não encolhe com o teclado; sem behavior="padding" o campo fica por baixo dele.
 */
export function useOffsetTeclado() {
  return useContext(HeaderHeightContext) ?? 0;
}

export function Tela({
  children,
  edges,
  rodape,
  fundo = cores.fundo,
  semPadding,
}: {
  children: ReactNode;
  edges?: Edge[];
  /** Fica fixo embaixo (ex.: botão principal). */
  rodape?: ReactNode;
  fundo?: string;
  semPadding?: boolean;
}) {
  const menu = useMenuVisivel();
  const offsetTeclado = useOffsetTeclado();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: fundo }} edges={(edges ?? ['bottom']).filter((e) => !(menu && e === 'bottom'))}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={offsetTeclado}>
        <ScrollView
          contentContainerStyle={semPadding ? { paddingBottom: 24 } : { padding: 20, gap: 16, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {rodape ? <View style={s.rodape}>{rodape}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Cartao({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const conteudo = <View style={[s.cartao, style]}>{children}</View>;
  if (!onPress) return conteudo;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      {conteudo}
    </Pressable>
  );
}

export function Titulo({ children, centro }: { children: ReactNode; centro?: boolean }) {
  return <Text style={[s.titulo, centro && { textAlign: 'center' }]}>{children}</Text>;
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <Text style={s.subtitulo}>{children}</Text>;
}

export function Texto({
  children,
  suave,
  negrito,
  centro,
  tamanho = 15,
  cor,
}: {
  children: ReactNode;
  suave?: boolean;
  negrito?: boolean;
  centro?: boolean;
  tamanho?: number;
  cor?: string;
}) {
  return (
    <Text
      style={{
        color: cor ?? (suave ? cores.textoSuave : cores.texto),
        fontSize: tamanho,
        lineHeight: tamanho * 1.4,
        fontWeight: negrito ? '700' : '400',
        textAlign: centro ? 'center' : undefined,
      }}>
      {children}
    </Text>
  );
}

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  desabilitado,
  carregando,
  icone,
  cor = cores.primaria,
}: {
  titulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario' | 'perigo' | 'perigoContorno' | 'claro';
  desabilitado?: boolean;
  carregando?: boolean;
  icone?: ReactNode;
  /** Cor de primario/secundario (ex.: a cor do serviço). */
  cor?: string;
}) {
  const estilos = {
    primario: { bg: cor, fg: '#fff', borda: cor },
    secundario: { bg: '#fff', fg: cor, borda: cor },
    perigo: { bg: cores.perigo, fg: '#fff', borda: cores.perigo },
    perigoContorno: { bg: '#fff', fg: cores.perigo, borda: cores.perigo },
    claro: { bg: '#fff', fg: cores.texto, borda: cores.borda },
  }[variante];
  return (
    <Pressable
      onPress={onPress}
      disabled={desabilitado || carregando}
      style={({ pressed }) => [
        s.botao,
        { backgroundColor: estilos.bg, borderColor: estilos.borda, opacity: desabilitado ? 0.45 : pressed ? 0.85 : 1 },
      ]}>
      {carregando ? (
        <ActivityIndicator color={estilos.fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {icone}
          <Text style={{ color: estilos.fg, fontWeight: '700', fontSize: 16 }}>{titulo}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Link({ children, onPress, cor = cores.primaria }: { children: ReactNode; onPress: () => void; cor?: string }) {
  return (
    <Text onPress={onPress} style={{ color: cor, fontWeight: '700', textAlign: 'center' }}>
      {children}
    </Text>
  );
}

export function Chips<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T | undefined;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.chips}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Pressable key={o.valor} onPress={() => onChange(o.valor)} style={[s.chip, ativo && s.chipAtivo]}>
            <Text style={{ color: ativo ? '#fff' : cores.texto, fontWeight: '600' }}>{o.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ChipsMulti<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <View style={s.chips}>
      {opcoes.map((o) => {
        const ativo = valor.includes(o.valor);
        return (
          <Pressable
            key={o.valor}
            onPress={() => onChange(ativo ? valor.filter((v) => v !== o.valor) : [...valor, o.valor])}
            style={[s.chip, ativo && s.chipAtivo]}>
            <Text style={{ color: ativo ? '#fff' : cores.texto, fontWeight: '600' }}>
              {ativo ? '✓ ' : ''}
              {o.rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Abas em pílula (ex.: Todos / Avaliações / Preço). */
export function Abas<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.abas}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Pressable key={o.valor} onPress={() => onChange(o.valor)} style={[s.aba, ativo && { backgroundColor: cores.primaria }]}>
            <Text style={{ color: ativo ? '#fff' : cores.textoSuave, fontWeight: '700', fontSize: 13 }}>{o.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Carregando() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundo }}>
      <ActivityIndicator color={cores.primaria} size="large" />
    </View>
  );
}

export function Erro({ children }: { children: ReactNode }) {
  return children ? <Text style={{ color: cores.perigo, fontWeight: '600' }}>{children}</Text> : null;
}

export function Rotulo({ children, obrigatorio }: { children: ReactNode; obrigatorio?: boolean }) {
  return (
    <Text style={s.rotulo}>
      {children}
      {obrigatorio ? <Text style={{ color: cores.perigo }}> *</Text> : null}
    </Text>
  );
}

export function Campo({
  rotulo,
  obrigatorio,
  icone,
  secureTextEntry,
  ...props
}: TextInputProps & { rotulo?: string; obrigatorio?: boolean; icone?: NomeIcone }) {
  const [oculto, setOculto] = useState(!!secureTextEntry);
  return (
    <View style={{ gap: 6 }}>
      {rotulo ? <Rotulo obrigatorio={obrigatorio}>{rotulo}</Rotulo> : null}
      <View style={[s.input, props.multiline && { minHeight: 90, alignItems: 'flex-start' }]}>
        {icone ? <Icone nome={icone} cor={cores.textoSuave} /> : null}
        <TextInput
          placeholderTextColor={cores.textoSuave}
          secureTextEntry={oculto}
          {...props}
          style={[{ flex: 1, fontSize: 16, color: cores.texto, paddingVertical: 12 }, props.multiline && { textAlignVertical: 'top' }]}
        />
        {secureTextEntry ? (
          <Pressable onPress={() => setOculto((o) => !o)} hitSlop={8}>
            <Icone nome={oculto ? 'eye-outline' : 'eye-off-outline'} cor={cores.textoSuave} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Campo de escolha em lista (substitui o dropdown nativo, que não existe igual nas 3 plataformas). */
export function Select<T extends string>({
  rotulo,
  obrigatorio,
  valor,
  opcoes,
  onChange,
  placeholder = 'Selecione',
  icone,
}: {
  rotulo?: string;
  obrigatorio?: boolean;
  valor: T | undefined;
  opcoes: { valor: T; rotulo: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
  icone?: NomeIcone;
}) {
  const [aberto, setAberto] = useState(false);
  const atual = opcoes.find((o) => o.valor === valor);
  return (
    <View style={{ gap: 6, flex: 1 }}>
      {rotulo ? <Rotulo obrigatorio={obrigatorio}>{rotulo}</Rotulo> : null}
      <Pressable style={s.input} onPress={() => setAberto(true)}>
        {icone ? <Icone nome={icone} cor={cores.textoSuave} /> : null}
        <Text style={{ flex: 1, fontSize: 16, paddingVertical: 12, color: atual ? cores.texto : cores.textoSuave }}>
          {atual?.rotulo ?? placeholder}
        </Text>
        <Icone nome="chevron-down" tamanho={18} cor={cores.textoSuave} />
      </Pressable>
      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <Pressable style={s.modalFundo} onPress={() => setAberto(false)}>
          <View style={s.modalCaixa}>
            {rotulo ? <Subtitulo>{rotulo}</Subtitulo> : null}
            <ScrollView style={{ maxHeight: 420 }}>
              {opcoes.map((o) => (
                <Pressable
                  key={o.valor}
                  onPress={() => {
                    onChange(o.valor);
                    setAberto(false);
                  }}
                  style={({ pressed }) => [s.opcao, pressed && { backgroundColor: cores.primariaClara }]}>
                  <Text style={{ fontSize: 16, color: cores.texto, flex: 1 }}>{o.rotulo}</Text>
                  {o.valor === valor ? <Icone nome="checkmark" cor={cores.primaria} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

export function Linha({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, style]}>{children}</View>;
}

/** Marca: patinha com coração + nome. */
export function Logo({ tamanho = 56, comNome = true }: { tamanho?: number; comNome?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <LogoMarca tamanho={tamanho} animado={false} />
      {comNome ? <Text style={{ fontSize: tamanho * 0.6, fontWeight: '800', color: cores.texto, letterSpacing: -0.5 }}>Petrilha</Text> : null}
    </View>
  );
}

/** Foto redonda com fallback (ícone ou iniciais). */
export function Avatar({ foto, nome, tamanho = 48, icone }: { foto?: string | null; nome?: string; tamanho?: number; icone?: NomeIcone }) {
  const base = { width: tamanho, height: tamanho, borderRadius: tamanho / 2 };
  if (foto) return <Image source={{ uri: foto }} style={base} />;
  const iniciais = (nome ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <View style={[base, { backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }]}>
      {icone || !iniciais ? (
        <Icone nome={icone ?? 'person'} tamanho={tamanho * 0.5} cor={cores.primaria} />
      ) : (
        <Text style={{ color: cores.primaria, fontWeight: '800', fontSize: tamanho * 0.36 }}>{iniciais}</Text>
      )}
    </View>
  );
}

export function Estrelas({ nota, tamanho = 14 }: { nota: number; tamanho?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={nota >= i - 0.25 ? 'star' : nota >= i - 0.75 ? 'star-half' : 'star-outline'} size={tamanho} color={cores.estrela} />
      ))}
    </View>
  );
}

/** "★ 4,9 (127 serviços)" */
export function Nota({ nota, total, rotulo = 'avaliações' }: { nota?: number; total?: number; rotulo?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name="star" size={14} color={cores.estrela} />
      <Text style={{ fontWeight: '700', color: cores.texto }}>{(nota ?? 0).toFixed(1).replace('.', ',')}</Text>
      {total != null ? <Text style={{ color: cores.textoSuave, fontSize: 13 }}>({total} {rotulo})</Text> : null}
    </View>
  );
}

/** Etiqueta pequena colorida (status, tipo de serviço). */
export function Selo({ texto, cor = cores.primaria, fundo = cores.primariaClara, icone }: { texto: string; cor?: string; fundo?: string; icone?: NomeIcone }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: fundo, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' }}>
      {icone ? <Ionicons name={icone} size={12} color={cor} /> : null}
      <Text style={{ color: cor, fontSize: 12, fontWeight: '700' }}>{texto}</Text>
    </View>
  );
}

/** Item de lista com ícone em círculo à esquerda. */
export function ItemIcone({ icone, titulo, desc, direita, cor = cores.primaria }: { icone: NomeIcone; titulo: string; desc?: string; direita?: ReactNode; cor?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cores.primariaClara, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nome={icone} tamanho={18} cor={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, color: cores.texto, fontWeight: '600' }}>{titulo}</Text>
        {desc ? <Text style={{ fontSize: 13, color: cores.textoSuave }}>{desc}</Text> : null}
      </View>
      {direita}
    </View>
  );
}

export function Divisor({ texto }: { texto?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
      {texto ? <Text style={{ color: cores.textoSuave }}>{texto}</Text> : null}
      <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
    </View>
  );
}

const s = StyleSheet.create({
  cartao: {
    backgroundColor: cores.cartao,
    borderRadius: raio.g,
    padding: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: cores.borda,
  },
  titulo: { fontSize: 24, fontWeight: '800', color: cores.texto, letterSpacing: -0.3 },
  subtitulo: { fontSize: 17, fontWeight: '700', color: cores.texto },
  botao: { borderRadius: raio.m, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: cores.borda,
    backgroundColor: cores.cartao,
  },
  chipAtivo: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  abas: { flexDirection: 'row', gap: 8 },
  aba: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center', backgroundColor: cores.cartao, borderWidth: 1, borderColor: cores.borda },
  rotulo: { fontSize: 14, fontWeight: '700', color: cores.texto },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: cores.cartao,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.m,
    paddingHorizontal: 14,
  },
  rodape: { padding: 16, paddingTop: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: cores.borda, gap: 8 },
  modalFundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 24 },
  modalCaixa: { backgroundColor: '#fff', borderRadius: raio.g, padding: 16, gap: 8, maxWidth: 480, width: '100%', alignSelf: 'center' },
  opcao: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8, borderRadius: raio.p },
});
