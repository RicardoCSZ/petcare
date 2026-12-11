import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Carregando, Cartao, Subtitulo, Tela, Texto, Titulo } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { criarPerfil } from '@/lib/api';
import { notify } from '@/lib/notify';
import { lerPapelInicial } from '@/lib/papel-inicial';
import type { Papel } from '@/lib/types';

/** Escolha de perfil: tutor, prestador ou pet shop (definitivo — as regras não deixam trocar). */
export default function EscolherPapel() {
  const { user, perfil, loading } = useAuth();
  const [salvando, setSalvando] = useState(false);
  // Veio de "Cadastre sua loja" (ex.: entrou com Google): já cria como pet shop.
  const [inicial] = useState(lerPapelInicial);
  useEffect(() => {
    if (inicial && user && !perfil?.papel && !loading) void escolher(inicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial, user, perfil?.papel, loading]);

  if (loading) return <Carregando />;
  if (!user) return <Redirect href="/login" />;
  if (perfil?.papel) return <Redirect href="/" />;

  async function escolher(papel: Papel) {
    if (!user || salvando) return;
    setSalvando(true);
    try {
      await criarPerfil(user.uid, { papel, nome: user.displayName?.trim() || user.email?.split('@')[0] || 'Usuário' });
      router.replace(papel === 'petshop' ? '/loja' : '/meus-dados');
    } catch {
      notify('Erro', 'Não foi possível salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela edges={['top', 'bottom']}>
      <View style={{ marginTop: 32, marginBottom: 8, gap: 6 }}>
        <Titulo>Como você vai usar o Petrilha?</Titulo>
        <Texto suave>Essa escolha não pode ser alterada depois.</Texto>
      </View>
      <Cartao onPress={() => escolher('tutor')}>
        <Text style={{ fontSize: 48 }}>🐶</Text>
        <Subtitulo>Tenho um pet</Subtitulo>
        <Texto suave>Quero contratar passeios, transporte ao pet shop e cuidadores.</Texto>
      </Cartao>
      <Cartao onPress={() => escolher('prestador')}>
        <Text style={{ fontSize: 48 }}>🦮</Text>
        <Subtitulo>Quero prestar serviços</Subtitulo>
        <Texto suave>Sou passeador, motorista pet ou cuidador (hospedagem).</Texto>
      </Cartao>
      <Cartao onPress={() => escolher('petshop')}>
        <Text style={{ fontSize: 48 }}>🏪</Text>
        <Subtitulo>Tenho um pet shop</Subtitulo>
        <Texto suave>Quero cadastrar minha loja e meus serviços (banho, tosa, veterinário…) para receber clientes.</Texto>
      </Cartao>
    </Tela>
  );
}
