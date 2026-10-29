import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { useWatch } from '@/lib/hooks';
import { watchNaoLidas } from '@/lib/notificacoes';

import { cores } from './ui';

/**
 * Cabeçalho verde da tela de início (como no CareLink): saudação, subtítulo e sino com o número
 * de notificações não lidas, que abre a central de notificações.
 */
export function CabecalhoInicio({
  nome,
  subtitulo,
  espacoAbaixo = 22,
}: {
  nome?: string;
  subtitulo: string;
  /** Mais espaço quando um cartão sobrepõe a parte de baixo do cabeçalho. */
  espacoAbaixo?: number;
}) {
  const primeiro = (nome ?? '').split(' ')[0];
  const { user } = useAuth();
  const avisos = useWatch(watchNaoLidas, user ? [user.uid] : null) ?? 0;
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: cores.primaria, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: espacoAbaixo }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>Olá{primeiro ? `, ${primeiro}` : ''}! 👋</Text>
          <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20 }}>{subtitulo}</Text>
        </View>
        <Pressable
          onPress={() => router.push('/notificacoes')}
          accessibilityRole="button"
          accessibilityLabel={avisos ? `Notificações, ${avisos} não lidas` : 'Notificações'}
          hitSlop={8}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="notifications-outline" size={21} color="#fff" />
          {avisos > 0 && (
            <View
              style={{
                position: 'absolute',
                top: -2,
                right: -2,
                minWidth: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: cores.perigo,
                borderWidth: 2,
                borderColor: cores.primaria,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 3,
              }}>
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{avisos > 9 ? '9+' : avisos}</Text>
            </View>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
