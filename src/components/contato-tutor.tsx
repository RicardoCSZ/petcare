import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { getContatoAgendamento } from '@/lib/agendamentos';

import { cores, raio } from './ui';

/** Só dígitos com DDI 55 (número brasileiro sem DDI ganha o 55). */
function paraWhatsApp(tel: string) {
  const d = tel.replace(/\D/g, '');
  return d.length <= 11 ? `55${d}` : d;
}

/**
 * Ligar ou chamar o tutor no WhatsApp, direto do agendamento (tutor traz o pet).
 * O telefone vem de agendamentosLoja/{id}/privado/contato; sem telefone, não mostra nada.
 */
export function ContatoTutor({ agendamentoId, tutorNome, petNome }: { agendamentoId: string; tutorNome: string; petNome: string }) {
  const [tel, setTel] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void getContatoAgendamento(agendamentoId).then((t) => vivo && setTel(t));
    return () => {
      vivo = false;
    };
  }, [agendamentoId]);
  if (!tel) return null;

  const primeiro = tutorNome.split(' ')[0];
  const msg = encodeURIComponent(`Olá, ${primeiro}! Aqui é do pet shop, sobre o agendamento de ${petNome}.`);
  const botoes = [
    { rotulo: 'Ligar', icone: 'call' as const, cor: cores.azul, fundo: cores.azulClaro, url: `tel:${tel.replace(/[^\d+]/g, '')}` },
    { rotulo: 'WhatsApp', icone: 'logo-whatsapp' as const, cor: '#1E8E4E', fundo: '#E3F3EC', url: `https://wa.me/${paraWhatsApp(tel)}?text=${msg}` },
  ];

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {botoes.map((b) => (
        <Pressable
          key={b.rotulo}
          onPress={() => void Linking.openURL(b.url)}
          accessibilityRole="button"
          accessibilityLabel={`${b.rotulo} para ${primeiro}`}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            minHeight: 44,
            borderRadius: raio.m,
            backgroundColor: b.fundo,
            opacity: pressed ? 0.7 : 1,
          })}>
          <Ionicons name={b.icone} size={18} color={b.cor} />
          <Text style={{ color: b.cor, fontWeight: '700' }}>{b.rotulo}</Text>
        </Pressable>
      ))}
    </View>
  );
}
