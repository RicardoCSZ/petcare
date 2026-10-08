import { router } from 'expo-router';
import { View } from 'react-native';

import { brl, dataHora, dividirValor, nomesPets, servicoPetShopLabel, textoDuracao } from '@/lib/format';
import type { Pedido } from '@/lib/types';

import { Cartao, Texto, cores } from './ui';
import { FotoPet, SeloStatus } from './visual';

export function tituloPedido(p: Pedido) {
  const pets = nomesPets(p);
  if (p.tipo === 'transporte') {
    return p.servicoPetShop ? `${servicoPetShopLabel[p.servicoPetShop].titulo} · ${p.pet.nome}` : `Transporte com ${p.pet.nome}`;
  }
  if (p.tipo === 'passeio') return `Passeio${p.duracaoMin ? ` de ${textoDuracao(p.duracaoMin)}` : ''} com ${pets}`;
  return `Pet sitter com ${pets}`;
}

export function CartaoPedido({ pedido, visao }: { pedido: Pedido; visao: 'tutor' | 'prestador' }) {
  const destaque = pedido.status === 'aguardando' && visao === 'prestador';
  return (
    <Cartao onPress={() => router.push(`/pedido/${pedido.id}`)} style={destaque ? { borderColor: cores.primaria, borderWidth: 2 } : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <FotoPet foto={pedido.pet.foto} especie={pedido.pet.especie} tamanho={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto negrito>
            {pedido.serieId ? '🔁 ' : ''}
            {tituloPedido(pedido)}
          </Texto>
          <Texto suave tamanho={13}>
            {dataHora(pedido.agendadoPara)} · {visao === 'tutor' ? pedido.prestadorNome : pedido.bairro}
          </Texto>
          <Texto suave tamanho={13}>
            {visao === 'tutor' ? brl(pedido.valor) : `Você recebe ${brl(dividirValor(pedido.valor).prestador)}`}
          </Texto>
        </View>
        <SeloStatus status={pedido.status} />
      </View>
    </Cartao>
  );
}
