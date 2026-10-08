import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao, Logo, cores } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

/** Tela 1 — Boas-vindas (quem ainda não entrou). */
export default function BoasVindas() {
  const { user } = useAuth();
  if (user) return <Redirect href="/" />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ alignItems: 'center', paddingTop: 40, gap: 12, paddingHorizontal: 24 }}>
        <Logo tamanho={64} />
        <Text style={{ textAlign: 'center', color: cores.textoSuave, fontSize: 16, lineHeight: 23 }}>
          Mais que um app,{'\n'}uma rede de cuidado{'\n'}
          <Text style={{ color: cores.primaria, fontWeight: '700' }}>para o seu pet.</Text>
        </Text>
      </View>

      {/* Ilustração: troque por uma foto (assets/images) quando tiver as imagens da marca. */}
      <LinearGradient
        colors={[cores.primariaClara, '#CFE9DE']}
        style={{ flex: 1, marginTop: 24, marginHorizontal: 20, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <MaterialCommunityIcons name="dog" size={150} color={cores.primaria} />
          <MaterialCommunityIcons name="cat" size={100} color={cores.primariaEscura} />
        </View>
        <View style={{ flexDirection: 'row', gap: 18, marginTop: 8 }}>
          {['paw', 'heart', 'paw'].map((n, i) => (
            <MaterialCommunityIcons key={i} name={n as 'paw'} size={22} color="#9CCFB9" />
          ))}
        </View>
      </LinearGradient>

      <View style={{ padding: 24, gap: 14 }}>
        <Botao titulo="Começar" onPress={() => router.push('/cadastro')} />
        <Text style={{ textAlign: 'center', color: cores.textoSuave }}>
          Já tem uma conta?{' '}
          <Text onPress={() => router.push('/login')} style={{ color: cores.primaria, fontWeight: '700' }}>
            Entrar
          </Text>
        </Text>
      </View>
    </SafeAreaView>
  );
}
