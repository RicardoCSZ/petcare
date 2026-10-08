import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { CepNaoEncontrado, buscarCep, mascaraCep, soDigitos, type Endereco } from '@/lib/cep';

import { Campo, cores } from './ui';

/**
 * Endereço a partir do CEP (como no CareLink): os 8 dígitos preenchem rua, bairro e cidade pelo ViaCEP.
 * `completo` (tutor, endereço do serviço) pede também rua, número e complemento; o prestador
 * só informa a região, porque o perfil dele é público.
 */
export function CamposEndereco({
  valor,
  onChange,
  completo,
}: {
  valor: Endereco;
  /** Setter de estado: atualizações funcionais, para resposta atrasada do CEP não apagar o que foi digitado depois. */
  onChange: Dispatch<SetStateAction<Endereco>>;
  completo: boolean;
}) {
  const [status, setStatus] = useState<'ocioso' | 'buscando' | 'naoEncontrado' | 'erro'>('ocioso');
  // Cidades pequenas têm CEP único, sem rua/bairro: deixa digitar.
  const [pedeBairro, setPedeBairro] = useState(!!valor.cidade && !valor.bairro);
  const [pedeRua, setPedeRua] = useState(!!valor.cidade && !valor.rua);
  const ultimaBusca = useRef(soDigitos(valor.cep));
  const digitado = useRef(soDigitos(valor.cep));

  async function aoMudarCep(texto: string) {
    const cep = mascaraCep(texto);
    const d = soDigitos(cep);
    digitado.current = d;
    onChange((v) => ({ ...v, cep }));
    if (d.length !== 8 || d === ultimaBusca.current) {
      if (d.length !== 8) setStatus('ocioso');
      return;
    }
    ultimaBusca.current = d;
    setStatus('buscando');
    try {
      const achado = await buscarCep(d);
      if (digitado.current !== d) return; // continuou digitando: resposta velha
      setPedeBairro(!achado.bairro);
      setPedeRua(!achado.rua);
      onChange((v) => ({ ...v, ...achado, numero: '', complemento: '' }));
      setStatus('ocioso');
    } catch (e) {
      if (digitado.current !== d) return;
      setStatus(e instanceof CepNaoEncontrado ? 'naoEncontrado' : 'erro');
      onChange((v) => ({ ...v, rua: '', bairro: '', cidade: '', uf: '' }));
    }
  }

  const set = (p: Partial<Endereco>) => onChange((v) => ({ ...v, ...p }));

  return (
    <View style={{ gap: 10 }}>
      <Campo rotulo="CEP" icone="location-outline" placeholder="00000-000" value={valor.cep} onChangeText={aoMudarCep} keyboardType="number-pad" maxLength={9} />

      {status === 'buscando' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator size="small" color={cores.primaria} />
          <Text style={{ color: cores.textoSuave }}>Buscando endereço...</Text>
        </View>
      ) : status === 'naoEncontrado' ? (
        <Text style={{ color: cores.perigo, fontSize: 13 }}>CEP não encontrado. Confira os números.</Text>
      ) : status === 'erro' ? (
        <Text style={{ color: cores.perigo, fontSize: 13 }}>Não foi possível buscar o CEP. Verifique sua internet.</Text>
      ) : valor.cidade ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="checkmark-circle" size={16} color={cores.primaria} />
          <Text style={{ color: cores.texto, flex: 1 }}>
            {[completo ? valor.rua : '', valor.bairro, `${valor.cidade} - ${valor.uf}`].filter(Boolean).join(', ')}
          </Text>
        </View>
      ) : null}

      {valor.cidade && (pedeBairro || pedeRua || completo) ? (
        <>
          {completo && pedeRua ? <Campo rotulo="Rua" value={valor.rua} onChangeText={(rua) => set({ rua })} /> : null}
          {completo ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 2 }}>
                <Campo rotulo="Número" placeholder="Nº" value={valor.numero} onChangeText={(numero) => set({ numero })} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 3 }}>
                <Campo rotulo="Complemento" placeholder="Apto, bloco..." value={valor.complemento} onChangeText={(complemento) => set({ complemento })} />
              </View>
            </View>
          ) : null}
          {pedeBairro ? <Campo rotulo="Bairro" value={valor.bairro} onChangeText={(bairro) => set({ bairro })} /> : null}
        </>
      ) : null}
    </View>
  );
}
