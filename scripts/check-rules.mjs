// Testes das regras do Firestore contra o projeto real, com as contas demo.
// mustFail precisa ser negado (permission-denied); mustPass precisa funcionar.
// Uso: npm run check-rules   (depois de npm run seed e do deploy das regras)

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  increment,
  limit,
  orderBy,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { demo, seedPassword, sessao } from './_firebase.mjs';

seedPassword();
let falhas = 0;

// Conta ativa: cada uma tem sua própria instância do SDK (veja _firebase.mjs).
let db;
const login = async (email) => {
  const s = await sessao(email);
  db = s.db;
  return s.uid;
};
const logout = async () => {};

async function mustFail(rotulo, fn) {
  try {
    await fn();
    falhas++;
    console.log('FALHA (permitido):', rotulo);
  } catch (e) {
    const ok = e.code === 'permission-denied';
    if (!ok) falhas++;
    console.log(ok ? 'ok  ' : `FALHA (${e.code ?? e.message})`, rotulo);
  }
}

async function mustPass(rotulo, fn) {
  try {
    await fn();
    console.log('ok  ', rotulo);
  } catch (e) {
    falhas++;
    console.log(`FALHA (${e.code ?? e.message})`, rotulo);
  }
}

// ---------- Descobre ids ----------
const joao = await login(demo('joao'));
const prestJoao = (await getDoc(doc(db, 'users', joao))).data();
await mustFail('prestador muda o próprio papel', () => updateDoc(doc(db, 'users', joao), { papel: 'tutor' }));
await mustFail('prestador se dá nota 5', () => updateDoc(doc(db, 'users', joao), { avaliacao: 5, avaliacoes: 99 }));
await mustPass('prestador edita a bio', () => updateDoc(doc(db, 'users', joao), { bio: prestJoao.bio ?? '' }));
await mustPass('prestador envia a foto do carro', () => updateDoc(doc(db, 'users', joao), { fotoVeiculo: 'data:image/jpeg;base64,AAAA' }));
await mustFail('foto do carro grande demais', () => updateDoc(doc(db, 'users', joao), { fotoVeiculo: 'x'.repeat(200001) }));
await mustPass('prestador tira a foto do carro', () => updateDoc(doc(db, 'users', joao), { fotoVeiculo: prestJoao.fotoVeiculo ?? null }));
await logout();

const carlos = await login(demo('carlos'));
await mustFail('prestador não verificado se verifica', () => updateDoc(doc(db, 'users', carlos), { verificado: true }));
await logout();
const ana = await login(demo('ana'));
await logout();

const maria = await login(demo('maria'));
const tutor = (await getDoc(doc(db, 'users', maria))).data();
const pets = await getDocs(query(collection(db, 'pets'), where('donoId', '==', maria)));
const pet = { id: pets.docs[0].id, ...pets.docs[0].data() };

await mustFail('tutor lê contato do prestador', () => getDoc(doc(db, 'contacts', joao)));
await mustFail('tutor edita perfil alheio', () => updateDoc(doc(db, 'users', joao), { nome: 'Hackeado' }));
await mustFail('tutor muda nota do prestador sem review', () => updateDoc(doc(db, 'users', joao), { avaliacao: 1 }));
await mustFail('telefone com campo extra em contacts', () => setDoc(doc(db, 'contacts', maria), { telefone: '1', cpf: '123' }));

function pedidoBase(extra = {}) {
  const p = {
    tipo: 'passeio',
    tutorId: maria,
    tutorNome: tutor.nome,
    prestadorId: joao,
    prestadorNome: prestJoao.nome,
    petId: pet.id,
    pet: { nome: pet.nome, especie: pet.especie, raca: pet.raca, porte: pet.porte, pesoKg: pet.pesoKg, temperamento: pet.temperamento, vacinas: pet.vacinas, castrado: pet.castrado },
    bairro: 'Pinheiros, São Paulo',
    // Longe no futuro: pedidos de teste não ocupam a agenda real dos prestadores demo.
    agendadoPara: Timestamp.fromMillis(Date.now() + 40 * 86_400_000),
    duracaoMin: 60,
    chavePreco: 'passeio',
    horas: 1,
    meias: 0,
    valor: prestJoao.precos.passeio60,
    petShopId: null,
    petShopNome: null,
    servicoPetShop: null,
    valorPetShop: null,
    status: 'aguardando',
    tempos: { aguardando: serverTimestamp() },
    avaliado: false,
    ...extra,
  };
  if (p.tipo !== 'passeio') {
    delete p.horas;
    delete p.meias;
  }
  return p;
}

async function criar(extra, { ocupacao = true, fimErrado = false } = {}) {
  const ref = doc(collection(db, 'pedidos'));
  const b = writeBatch(db);
  const p = pedidoBase(extra);
  b.set(ref, p);
  if (ocupacao) {
    const fimMs = p.agendadoPara.toMillis() + (p.duracaoMin ?? 60) * 60_000 - (fimErrado ? 30 * 60_000 : 0);
    b.set(doc(db, 'ocupacoes', ref.id), { prestadorId: p.prestadorId, inicio: p.agendadoPara, fim: Timestamp.fromMillis(fimMs) });
  }
  b.set(doc(db, 'pedidoPrivado', ref.id), { tutorId: maria, prestadorId: extra?.prestadorId ?? joao, endereco: 'Rua X, 1', telefone: '(11) 9' });
  await b.commit();
  return ref.id;
}

await mustFail('pedido com preço menor que o do prestador', () => criar({ valor: 100 }));
await mustFail('pedido 30 min cobrando como 60', () => criar({ duracaoMin: 30 }));
const { passeio30: p30, passeio60: p60 } = prestJoao.precos;
await mustFail('1h30 cobrando só 1 h', () => criar({ duracaoMin: 90, horas: 1, meias: 1, valor: p60 }));
await mustFail('1h30 declarado como 2 meias horas', () => criar({ duracaoMin: 90, horas: 0, meias: 3, valor: 3 * p30 }));
await mustFail('passeio de 5 h', () => criar({ duracaoMin: 300, horas: 5, meias: 0, valor: 5 * p60 }));
await mustFail('passeio de 45 min', () => criar({ duracaoMin: 45, horas: 0, meias: 1, valor: p30 }));
await mustFail('transporte com horas de passeio', () => criar({ tipo: 'transporte', chavePreco: 'transporte', duracaoMin: null, valor: prestJoao.precos.transporte, horas: 1 }));
await mustFail('pedido já concluído', () => criar({ status: 'concluido', tempos: { concluido: serverTimestamp() } }));
await mustFail('pedido com pet inexistente', () => criar({ petId: 'nao-existe' }));
await mustFail('passeio com prestador que não faz passeio', () => criar({ prestadorId: carlos, prestadorNome: 'Carlos Lima' }));
await mustFail('pedido com nome de tutor falso', () => criar({ tutorNome: 'Outra Pessoa' }));
await mustFail('pedido com campo extra', () => criar({ desconto: 50 }));
await mustFail('série com id gigante', () => criar({ serieId: 'x'.repeat(41) }));
await mustFail('série com id que não é texto', () => criar({ serieId: 123 }));
await mustPass('passeio recorrente: 2 pedidos da mesma série', async () => {
  const serieId = `steste${Date.now().toString(36)}`;
  const semana = 7 * 86_400_000;
  const a = await criar({ serieId });
  const b = await criar({ serieId, agendadoPara: Timestamp.fromMillis(Date.now() + 40 * 86_400_000 + semana) });
  // Não deixa a série de teste na agenda do prestador demo.
  await ir('cancelado', undefined, { pedidoId: a });
  await ir('cancelado', undefined, { pedidoId: b });
});
await mustFail('pedido sem reservar o horário', () => criar({}, { ocupacao: false }));
await mustFail('reserva com fim errado', () => criar({}, { fimErrado: true }));
await mustFail('reserva avulsa, sem pedido', () =>
  setDoc(doc(db, 'ocupacoes', 'avulsa-teste'), { prestadorId: joao, inicio: Timestamp.now(), fim: Timestamp.now() }),
);

const petShops = await getDocs(collection(db, 'petShops'));
if (petShops.size) {
  const shop = petShops.docs[0];
  const [servico, preco] = Object.entries(shop.data().servicos)[0];
  const transporte = {
    tipo: 'transporte', chavePreco: 'transporte', duracaoMin: null, valor: prestJoao.precos.transporte,
    petShopId: shop.id, petShopNome: shop.data().nome, servicoPetShop: servico,
  };
  await mustFail('transporte com preço de pet shop adulterado', () => criar({ ...transporte, valorPetShop: preco - 1 }));
  let idTransporte;
  await mustPass('transporte válido', async () => {
    idTransporte = await criar({ ...transporte, valorPetShop: preco });
  });
  await mustFail('transporte com motorista sem CNH e CRLV aprovados', () =>
    criar({ ...transporte, prestadorId: carlos, prestadorNome: 'Carlos Lima', valor: 4500, valorPetShop: preco }),
  );
  if (idTransporte) {
    await logout();
    await login(demo('joao'));
    const carro = (await getDoc(doc(db, 'verificacaoDocs', `${joao}_crlv`))).data()?.veiculo;
    const noPedido = carro && { modelo: carro.modelo, cor: carro.cor, placa: carro.placa };
    await mustFail('aceita transporte sem informar o carro', () => ir('aceito', undefined, { pedidoId: idTransporte }));
    await mustFail('aceita transporte com placa diferente do CRLV', () =>
      ir('aceito', undefined, { pedidoId: idTransporte, campos: { veiculo: { ...noPedido, placa: 'AAA0A00' } } }),
    );
    await mustPass('aceita transporte com o carro do CRLV', () => ir('aceito', undefined, { pedidoId: idTransporte, campos: { veiculo: noPedido } }));
    await mustFail('prestador troca o carro depois do aceite', () =>
      updateDoc(doc(db, 'pedidos', idTransporte), { veiculo: { ...noPedido, cor: 'Rosa' } }),
    );
    await logout();
    await login(demo('maria'));
  }
  // Não deixa pedido de teste pendurado na conta demo.
  if (idTransporte) await ir('cancelado', undefined, { pedidoId: idTransporte });
  // Vários serviços no mesmo transporte: valorPetShop = soma.
  const [servico2, preco2] = Object.entries(shop.data().servicos)[1] ?? [];
  if (servico2) {
    const extra = { ...transporte, servicosExtras: [servico2] };
    await mustFail('transporte com 2 serviços cobrando só um', () => criar({ ...extra, valorPetShop: preco }));
    await mustFail('serviço extra repetindo o principal', () => criar({ ...transporte, servicosExtras: [servico], valorPetShop: preco * 2 }));
    await mustFail('serviço extra que o pet shop não tem', () => criar({ ...transporte, servicosExtras: ['inexistente'], valorPetShop: preco }));
    let idDoisServicos;
    await mustPass('transporte com 2 serviços', async () => {
      idDoisServicos = await criar({ ...extra, valorPetShop: preco + preco2 });
    });
    if (idDoisServicos) await ir('cancelado', undefined, { pedidoId: idDoisServicos });
  }
  await mustFail('passeio com serviço extra de pet shop', () => criar({ servicosExtras: [servico] }));
} else {
  console.log('(sem pet shops: testes de transporte pulados — veja instruções do seed)');
}

let id;
await mustPass('tutor cria passeio válido', async () => {
  id = await criar();
});
await mustPass('tutor cria passeio de 1h30 com preço certo', async () => {
  const id90 = await criar({ duracaoMin: 90, horas: 1, meias: 1, valor: p60 + p30 });
  await mustFail('cancelar sem liberar o horário', () => ir('cancelado', undefined, { pedidoId: id90, liberar: false }));
  await ir('cancelado', undefined, { pedidoId: id90 });
});
await mustFail('tutor apaga a reserva de pedido ativo', () => deleteDoc(doc(db, 'ocupacoes', id)));
await mustFail('tutor aceita o próprio pedido', () => updateDoc(doc(db, 'pedidos', id), { status: 'aceito', 'tempos.aceito': serverTimestamp() }));
await mustFail('tutor muda o valor depois', () => updateDoc(doc(db, 'pedidos', id), { valor: 1 }));
await mustPass('tutor lê os dados privados', () => getDoc(doc(db, 'pedidoPrivado', id)));
await logout();

await login(demo('ana'));
await mustFail('outro prestador lê o pedido', () => getDoc(doc(db, 'pedidos', id)));
await mustFail('outro prestador aceita o pedido', () => updateDoc(doc(db, 'pedidos', id), { status: 'aceito', 'tempos.aceito': serverTimestamp() }));
await mustFail('prestador lê pet do tutor', () => getDoc(doc(db, 'pets', pet.id)));
await logout();

await login(demo('joao'));
const presencaRef = (pedidoId, tipo) => doc(db, 'pedidos', pedidoId, 'presenca', tipo);
const presencaOk = (extra = {}) => ({ em: serverTimestamp(), distanciaM: 40, precisaoM: 12, ...extra });
const checkIn = (pedidoId = id, extra) => setDoc(presencaRef(pedidoId, 'checkin'), presencaOk(extra));
/** Transição como o app faz: status + horário, e o contador do prestador quando a transição conta. */
async function ir(status, tempo = serverTimestamp(), { pedidoId = id, stats = true, extra = 1, marca, liberar = true, checkout = status === 'concluido', campos = {} } = {}) {
  const atual = (await getDoc(doc(db, 'pedidos', pedidoId))).data();
  const contador =
    atual.status === 'aguardando' && status === 'aceito' ? 'aceitos'
    : status === 'concluido' ? 'concluidos'
    : atual.status === 'aceito' && status === 'cancelado' ? 'cancelados'
    : status === 'expirado' ? 'semResposta' : null;
  const b = writeBatch(db);
  b.update(doc(db, 'pedidos', pedidoId), { status, [`tempos.${status}`]: tempo, ...campos });
  if (checkout) b.set(presencaRef(pedidoId, 'checkout'), presencaOk());
  if (liberar && ['cancelado', 'recusado', 'expirado'].includes(status)) b.delete(doc(db, 'ocupacoes', pedidoId));
  if (contador && stats) {
    b.update(doc(db, 'users', atual.prestadorId), { [contador]: increment(extra), statsPedido: marca ?? `${pedidoId}:${status}` });
  }
  await b.commit();
}
await mustFail('prestador lê endereço antes de aceitar', () => getDoc(doc(db, 'pedidoPrivado', id)));
await mustFail('prestador pula direto para concluído', () => ir('concluido'));
await mustFail('prestador aceita com horário falso', () => ir('aceito', Timestamp.fromMillis(Date.now() - 86400_000)));
await mustFail('prestador aceita sem contar nas estatísticas', () => ir('aceito', undefined, { stats: false }));
await mustFail('prestador conta 2 aceites de uma vez', () => ir('aceito', undefined, { extra: 2 }));
await mustFail('prestador infla estatística sem transição', () =>
  updateDoc(doc(db, 'users', joao), { aceitos: increment(1), statsPedido: `${id}:aceito` }),
);
await mustPass('prestador aceita', () => ir('aceito'));
await mustFail('prestador reaproveita a marca do aceite', () =>
  updateDoc(doc(db, 'users', joao), { concluidos: increment(1), statsPedido: `${id}:aceito` }),
);
await mustPass('prestador lê endereço depois de aceitar', async () => {
  // A regra lê o status do pedido; logo após aceitar pode levar um instante.
  for (let i = 0; ; i++) {
    try {
      return await getDoc(doc(db, 'pedidoPrivado', id));
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
});
await mustPass('prestador: a caminho', () => ir('a_caminho'));
await mustFail('prestador volta status', () => ir('aceito'));
await mustFail('sai de "a caminho" sem check-in', () => ir('em_andamento'));
await mustFail('check-in guardando coordenadas', () => checkIn(id, { lat: -23.5, lng: -46.6 }));
await mustFail('check-in a 5 km', () => checkIn(id, { distanciaM: 5000 }));
await mustFail('check-in com horário falso', () => checkIn(id, { em: Timestamp.fromMillis(Date.now() - 3_600_000) }));
await mustFail('check-out antes de buscar o pet', () => setDoc(presencaRef(id, 'checkout'), presencaOk()));
await mustPass('prestador faz check-in no endereço', () => checkIn());
await mustFail('prestador refaz o check-in', () => checkIn(id, { distanciaM: 10 }));
await mustPass('prestador: em andamento', () => ir('em_andamento'));
await mustFail('prestador conclui sem check-out', () => ir('concluido', undefined, { checkout: false }));
await mustFail('prestador conclui sem contar', () => ir('concluido', undefined, { stats: false }));
await mustPass('prestador: concluído (com check-out)', () => ir('concluido'));
await mustFail('prestador se avalia', () => setDoc(doc(db, 'reviews', id), { tutorId: joao, tutorNome: 'x', prestadorId: joao, nota: 5, comentario: '', criadoEm: serverTimestamp() }));
await logout();

await login(demo('maria'));
await mustFail('tutor cancela pedido concluído', () => ir('cancelado'));
await mustPass('tutora vê check-in e check-out', () => getDocs(collection(db, 'pedidos', id, 'presenca')));
await mustFail('tutora cria check-out', () => setDoc(doc(db, 'pedidos', id, 'presenca', 'checkout2'), { em: serverTimestamp(), distanciaM: 1, precisaoM: 1 }));

async function avaliar(nota, { media } = {}) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'users', joao);
    const p = (await tx.get(ref)).data();
    const n = p.avaliacoes ?? 0;
    tx.set(doc(db, 'reviews', id), { tutorId: maria, tutorNome: tutor.nome, prestadorId: joao, nota, comentario: 'Teste das regras', criadoEm: serverTimestamp() });
    tx.update(ref, { avaliacao: media ?? Math.round((((p.avaliacao ?? 0) * n + nota) / (n + 1)) * 100) / 100, avaliacoes: n + 1, ultimaReview: id });
    tx.update(doc(db, 'pedidos', id), { avaliado: true });
  });
}
await mustFail('nota 6', () => avaliar(6));
await mustFail('média fora da faixa', () => avaliar(5, { media: 9 }));
await mustPass('tutor avalia pedido concluído', () => avaliar(5));
await mustFail('segunda avaliação do mesmo pedido', () => avaliar(5));

// Cancelamento
let id2;
await mustPass('tutor cria outro passeio', async () => {
  id2 = await criar();
});
await mustPass('tutor cancela antes do aceite (não conta)', () => ir('cancelado', undefined, { pedidoId: id2 }));
let id3;
await mustPass('tutor cria terceiro passeio', async () => {
  id3 = await criar({ observacoes: 'Ele puxa a guia perto de gatos.' });
});
await mustFail('observações gigantes', () => criar({ observacoes: 'x'.repeat(501) }));
await mustFail('pet com foto acima de 200 KB', () =>
  updateDoc(doc(db, 'pets', pet.id), { foto: 'data:image/jpeg;base64,' + 'A'.repeat(200_001) }),
);
await mustPass('foto de perfil pequena', () => updateDoc(doc(db, 'users', maria), { foto: null }));
await logout();
await login(demo('joao'));
await mustPass('prestador aceita o terceiro', () => ir('aceito', undefined, { pedidoId: id3 }));
await logout();
await login(demo('maria'));
await mustFail('tutor cancela aceito sem contar', () => ir('cancelado', undefined, { pedidoId: id3, stats: false }));
await mustFail('tutor mexe em outra estatística do prestador', () =>
  updateDoc(doc(db, 'users', joao), { concluidos: increment(-1), statsPedido: `${id3}:cancelado` }),
);
await mustPass('tutor cancela aceito (conta cancelamento)', () => ir('cancelado', undefined, { pedidoId: id3 }));
await logout();

// Cancelamento a menos de 30 min do horário: bloqueado depois do aceite.
await login(demo('maria'));
let idEmCima;
await mustPass('tutor cria pedido para daqui a 20 min', async () => {
  idEmCima = await criar({ agendadoPara: Timestamp.fromMillis(Date.now() + 20 * 60_000) });
});
await logout();
await login(demo('joao'));
await ir('aceito', undefined, { pedidoId: idEmCima });
await logout();
await login(demo('maria'));
await mustFail('tutor cancela aceito a menos de 30 min', () => ir('cancelado', undefined, { pedidoId: idEmCima }));
await logout();
await login(demo('joao'));
await ir('a_caminho', undefined, { pedidoId: idEmCima });
await checkIn(idEmCima);
await ir('em_andamento', undefined, { pedidoId: idEmCima });
await ir('concluido', undefined, { pedidoId: idEmCima });
await logout();
await login(demo('joao'));
await mustFail('prestador aceita pedido cancelado', () =>
  updateDoc(doc(db, 'pedidos', id2), { status: 'aceito', 'tempos.aceito': serverTimestamp() }),
);
await mustFail('prestador lê endereço de pedido cancelado', () => getDoc(doc(db, 'pedidoPrivado', id2)));
await mustFail('prestador cria pet shop', () => setDoc(doc(db, 'petShops', 'fake'), { nome: 'Fake', endereco: '', avaliacao: 5, servicos: {} }));
await logout();

// ---------- Verificação de documentos ----------
const IMG = 'data:image/jpeg;base64,AAAA';
const enviar = (uid, tipo, extra = {}, imagem = IMG) => {
  const b = writeBatch(db);
  b.set(doc(db, 'verificacaoImagens', `${uid}_${tipo}`), { uid, imagem });
  b.set(doc(db, 'verificacaoDocs', `${uid}_${tipo}`), {
    uid, nome: 'Carlos Lima', tipo, status: 'pendente', enviadoEm: serverTimestamp(), ...extra,
  });
  return b.commit();
};

await login(demo('carlos'));
await mustFail('documento sem CPF na identidade', () => enviar(carlos, 'identidade'));
await mustFail('CPF fora da identidade', () => enviar(carlos, 'selfie', { cpf: '52998224725' }));
await mustFail('documento já aprovado pelo próprio prestador', () => enviar(carlos, 'selfie', { status: 'aprovado' }));
await mustFail('documento em nome de outra pessoa', () => enviar(joao, 'selfie'));
await mustFail('imagem acima de 900 KB', () => enviar(carlos, 'selfie', {}, 'data:image/jpeg;base64,' + 'A'.repeat(900_000)));
await mustPass('prestador envia selfie', () => enviar(carlos, 'selfie'));
await mustPass('prestador lê o próprio documento', () => getDoc(doc(db, 'verificacaoDocs', `${carlos}_selfie`)));
const CARRO = { modelo: 'Fiat Argo', cor: 'Prata', ano: 2020, placa: 'TST1A23' };
/** CRLV como o app envia: pausa o transporte no mesmo batch. */
const enviarCrlv = (uid, veiculo, { pausa = true } = {}) => {
  const b = writeBatch(db);
  if (pausa) b.update(doc(db, 'users', uid), { transporteOk: false });
  b.set(doc(db, 'verificacaoImagens', `${uid}_crlv`), { uid, imagem: IMG });
  b.set(doc(db, 'verificacaoDocs', `${uid}_crlv`), {
    uid, nome: 'Carlos Lima', tipo: 'crlv', status: 'pendente', enviadoEm: serverTimestamp(), ...(veiculo && { veiculo }),
  });
  return b.commit();
};
await mustFail('CRLV sem os dados do carro', () => enviarCrlv(carlos, null));
await mustFail('CRLV com placa inválida', () => enviarCrlv(carlos, { ...CARRO, placa: 'ABC-12' }));
await mustFail('CRLV com ano inválido', () => enviarCrlv(carlos, { ...CARRO, ano: 1900 }));
await mustFail('carro fora do CRLV', () => enviar(carlos, 'selfie', { veiculo: CARRO }));
await mustPass('prestador envia CRLV', () => enviarCrlv(carlos, CARRO));
await mustFail('prestador se libera para transporte', () => updateDoc(doc(db, 'users', carlos), { transporteOk: true }));
await mustFail('prestador muda o carro do perfil', () => updateDoc(doc(db, 'users', carlos), { veiculo: { modelo: 'Ferrari', cor: 'Vermelha', ano: 2024 } }));
await mustFail('prestador lê documento de outro', () => getDoc(doc(db, 'verificacaoImagens', `${joao}_identidade`)));
await mustFail('prestador reenvia documento aprovado de outro', () => enviar(joao, 'identidade', { cpf: '52998224725' }));
await logout();

await login(demo('joao'));
await mustFail('reenviar documento já aprovado', () =>
  setDoc(doc(db, 'verificacaoImagens', `${joao}_identidade`), { uid: joao, imagem: IMG }),
);
const carroJoao = (await getDoc(doc(db, 'verificacaoDocs', `${joao}_crlv`))).data()?.veiculo;
await mustFail('troca a imagem do CRLV aprovado sem reenviar o documento', () =>
  setDoc(doc(db, 'verificacaoImagens', `${joao}_crlv`), { uid: joao, imagem: IMG }),
);
await mustFail('troca de carro sem pausar o transporte', () => enviarCrlv(joao, carroJoao, { pausa: false }));
await mustPass('troca de carro pausa o transporte', () => enviarCrlv(joao, carroJoao));
await logout();

await login(demo('maria'));
await mustFail('tutor envia documento', () => enviar(maria, 'selfie'));
await mustFail('tutor lê documento do prestador', () => getDoc(doc(db, 'verificacaoDocs', `${joao}_identidade`)));
await mustFail('tutor lê imagem do prestador', () => getDoc(doc(db, 'verificacaoImagens', `${carlos}_selfie`)));
await logout();

await login(demo('ana'));
await mustFail('verificada passa a oferecer transporte sem CNH mantendo o selo', () =>
  updateDoc(doc(db, 'users', ana), { servicos: ['passeio', 'petsitter', 'transporte'] }),
);
await mustPass('ana edita bio mantendo o selo', () => updateDoc(doc(db, 'users', ana), { bio: 'Pet sitter de gatos e cães pequenos. Administro medicamentos.' }));
await logout();

const admin = await login(demo('admin'));
const selfieCarlos = doc(db, 'verificacaoDocs', `${carlos}_selfie`);
await mustPass('admin lê fila de documentos', () => getDocs(query(collection(db, 'verificacaoDocs'), where('status', '==', 'pendente'))));
await mustPass('admin vê imagem', () => getDoc(doc(db, 'verificacaoImagens', `${carlos}_selfie`)));
await mustFail('admin recusa sem motivo', () => updateDoc(selfieCarlos, { status: 'recusado', motivo: '', analisadoEm: serverTimestamp() }));
await mustFail('admin dá selo sem documentos aprovados', () => updateDoc(doc(db, 'users', carlos), { verificado: true }));
await mustPass('admin recusa com motivo', () => updateDoc(selfieCarlos, { status: 'recusado', motivo: 'Teste das regras: foto ilegível', analisadoEm: serverTimestamp() }));
await mustFail('admin altera outros campos do documento', () => updateDoc(selfieCarlos, { tipo: 'cnh' }));
await mustPass('admin mantém selo de quem tem documentos', () => updateDoc(doc(db, 'users', ana), { verificado: true }));
await mustFail('admin se dá o selo', () => updateDoc(doc(db, 'users', admin), { verificado: true }));
const publico = (v) => ({ modelo: v.modelo, cor: v.cor, ano: v.ano });
await mustFail('admin libera transporte sem CNH e CRLV aprovados', () =>
  updateDoc(doc(db, 'users', carlos), { transporteOk: true, veiculo: publico(CARRO) }),
);
await mustFail('admin libera transporte com CRLV em análise', () =>
  updateDoc(doc(db, 'users', joao), { transporteOk: true, veiculo: publico(carroJoao) }),
);
await mustPass('admin aprova o novo CRLV', () =>
  updateDoc(doc(db, 'verificacaoDocs', `${joao}_crlv`), { status: 'aprovado', motivo: '', analisadoEm: serverTimestamp() }),
);
await mustFail('admin publica carro diferente do CRLV', () =>
  updateDoc(doc(db, 'users', joao), { transporteOk: true, veiculo: { ...publico(carroJoao), cor: 'Rosa' } }),
);
await mustPass('admin libera transporte com CNH e CRLV aprovados', () =>
  updateDoc(doc(db, 'users', joao), { transporteOk: true, veiculo: publico(carroJoao) }),
);
// Não deixa o CRLV de teste do Carlos na fila do admin.
await deleteDoc(doc(db, 'verificacaoDocs', `${carlos}_crlv`));
await deleteDoc(doc(db, 'verificacaoImagens', `${carlos}_crlv`));
await logout();

// ---------- Chat ----------
const cid = [maria, joao].sort().join('_');
const conversa = (pedidoId, extra = {}) => ({
  participantes: [maria, joao].sort(),
  info: { [maria]: { nome: 'Maria Souza' }, [joao]: { nome: 'João Silva' } },
  pedidoId,
  ...extra,
});
const msg = (texto, remetenteId) => ({ remetenteId, texto, criadoEm: serverTimestamp() });
async function enviarMsg(c, remetenteId, texto, { resumoDe = remetenteId } = {}) {
  const b = writeBatch(db);
  b.set(doc(collection(db, 'conversas', c, 'mensagens')), msg(texto, remetenteId));
  b.update(doc(db, 'conversas', c), { ultimaMensagem: texto, ultimoRemetente: resumoDe, atualizadoEm: serverTimestamp() });
  await b.commit();
}

await login(demo('maria'));
await mustFail('conversa com prestador sem pedido', () => {
  const ids = [maria, carlos].sort();
  return setDoc(doc(db, 'conversas', ids.join('_')), { participantes: ids, info: {}, pedidoId: id });
});
await mustFail('conversa com id que não é o par', () => setDoc(doc(db, 'conversas', 'qualquer'), conversa(id)));
await mustPass('tutor abre conversa do pedido', () => setDoc(doc(db, 'conversas', cid), conversa(id), { merge: true }));
await mustPass('tutor envia mensagem', () => enviarMsg(cid, maria, 'Oi João! O Thor puxa a guia, ok?'));
await mustFail('mensagem em nome do prestador', () => enviarMsg(cid, joao, 'Mensagem falsa'));
await mustFail('resumo em nome do prestador', () => enviarMsg(cid, maria, 'Oi', { resumoDe: joao }));
await mustFail('mensagem vazia', () => enviarMsg(cid, maria, ''));
await mustFail('marca leitura do outro', () => updateDoc(doc(db, 'conversas', cid), { [`lidoEm.${joao}`]: serverTimestamp() }));
await mustPass('marca a própria leitura', () => updateDoc(doc(db, 'conversas', cid), { [`lidoEm.${maria}`]: serverTimestamp() }));
await mustFail('troca participantes', () => updateDoc(doc(db, 'conversas', cid), { participantes: [maria, carlos].sort() }));
await logout();

await login(demo('joao'));
await mustPass('prestador lê as mensagens', () => getDocs(collection(db, 'conversas', cid, 'mensagens')));
await mustPass('prestador responde', () => enviarMsg(cid, joao, 'Tranquilo, Maria! Levo a guia curta.'));
await logout();

await login(demo('ana'));
await mustFail('terceiro lê a conversa', () => getDoc(doc(db, 'conversas', cid)));
await mustFail('terceiro lê as mensagens', () => getDocs(collection(db, 'conversas', cid, 'mensagens')));
await mustFail('terceiro escreve na conversa', () => enviarMsg(cid, ana, 'Oi'));
await logout();

// ---------- Fotos durante o serviço ----------
const foto = (autorId, extra = {}) => ({ autorId, imagem: 'data:image/jpeg;base64,AAAA', legenda: 'No parque', criadoEm: serverTimestamp(), ...extra });
await login(demo('maria'));
let idFoto;
await mustPass('tutor cria passeio para fotos', async () => {
  idFoto = await criar();
});
await mustFail('foto antes do aceite', async () => {
  await logout();
  await login(demo('joao'));
  await addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao));
});
await mustPass('prestador aceita (fotos)', () => ir('aceito', undefined, { pedidoId: idFoto }));
await mustFail('foto depois do aceite, antes do passeio', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao)));
await ir('a_caminho', undefined, { pedidoId: idFoto });
await mustFail('foto a caminho', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao)));
await checkIn(idFoto);
await ir('em_andamento', undefined, { pedidoId: idFoto });
let fotoId;
await mustPass('prestador envia foto', async () => {
  fotoId = (await addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao))).id;
});
await mustFail('foto acima de 400 KB', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao, { imagem: 'A'.repeat(400_001) })));
await mustFail('foto em nome de outro', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(maria)));
await logout();
await login(demo('maria'));
await mustPass('tutor vê as fotos', () => getDocs(collection(db, 'pedidos', idFoto, 'fotos')));
await mustFail('tutor envia foto', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(maria)));
await mustFail('tutor apaga foto do prestador', () => deleteDoc(doc(db, 'pedidos', idFoto, 'fotos', fotoId)));
await logout();
await login(demo('ana'));
await mustFail('terceiro vê as fotos', () => getDocs(collection(db, 'pedidos', idFoto, 'fotos')));
await logout();
await login(demo('joao'));
await mustPass('prestador apaga foto enviada por engano', () => deleteDoc(doc(db, 'pedidos', idFoto, 'fotos', fotoId)));
await ir('concluido', undefined, { pedidoId: idFoto });
await mustFail('foto depois de concluído', () => addDoc(collection(db, 'pedidos', idFoto, 'fotos'), foto(joao)));
await logout();

// ---------- Hospedagem (na casa do cuidador, por diária) ----------
{
  const diaria = prestJoao.precos.petsitter;
  const hosp = (extra = {}) => ({
    tipo: 'petsitter', chavePreco: 'petsitter', diarias: 2, duracaoMin: 2880, entrega: 'tutor', valor: 2 * diaria, ...extra,
  });
  await login(demo('maria'));
  await mustFail('hospedagem sem diárias (visita antiga)', () => {
    const { diarias, entrega, ...antigo } = hosp({ duracaoMin: null, valor: diaria });
    return criar(antigo);
  });
  await mustFail('2 diárias cobrando 1', () => criar(hosp({ valor: diaria })));
  await mustFail('diárias e duração diferentes', () => criar(hosp({ duracaoMin: 1440 })));
  await mustFail('hospedagem de 31 diárias', () => criar(hosp({ diarias: 31, duracaoMin: 31 * 1440, valor: 31 * diaria })));
  await mustFail('entrega inventada', () => criar(hosp({ entrega: 'uber' })));
  await mustFail('passeio com diárias', () => criar({ diarias: 1 }));
  let idHosp;
  await mustPass('hospedagem de 2 diárias, tutor leva', async () => {
    idHosp = await criar(hosp());
  });
  await logout();
  if (idHosp) {
    await login(demo('joao'));
    const endJoao = (await getDoc(doc(db, 'contacts', joao))).data()?.endereco ?? '';
    await mustFail('aceite sem o endereço do cuidador', () => ir('aceito', undefined, { pedidoId: idHosp }));
    await mustFail('aceite com endereço inventado', () => ir('aceito', undefined, { pedidoId: idHosp, campos: { enderecoCuidador: 'Rua Falsa, 123' } }));
    await mustPass('aceite libera o endereço do cuidador', () => ir('aceito', undefined, { pedidoId: idHosp, campos: { enderecoCuidador: endJoao } }));
    await mustFail('tutor leva: cuidador não sai "a caminho"', () => ir('a_caminho', undefined, { pedidoId: idHosp }));
    await mustPass('cuidador recebe o pet (hospedado)', () => ir('em_andamento', undefined, { pedidoId: idHosp }));
    await mustFail('cuidador muda o endereço depois', () => updateDoc(doc(db, 'pedidos', idHosp), { enderecoCuidador: 'Outra Rua, 1' }));
    await mustFail('rotina do 2º dia já no 1º dia', () =>
      setDoc(doc(db, 'pedidos', idHosp, 'diario', 'tarefa_1_0'), {
        prestadorId: joao, tutorId: maria, tipo: 'tarefa', tarefa: 'x', status: 'feito', nota: '', criadoEm: serverTimestamp(),
      }),
    );
    await logout();
    await login(demo('maria'));
    await mustPass('tutora lê o endereço do cuidador no pedido', async () => {
      const p = (await getDoc(doc(db, 'pedidos', idHosp))).data();
      if (p.enderecoCuidador !== endJoao) throw new Error('endereço diferente');
    });
    await logout();
    await login(demo('joao'));
    await mustPass('tutor buscou: cuidador conclui com check-out', () => ir('concluido', undefined, { pedidoId: idHosp }));
    await logout();
  }
}

// ---------- Diário de cuidados (pet sitter) ----------
const ROTINA = ['Colocar comida', 'Trocar a água', 'Brincar'];
const sitter = (extra = {}) => ({
  tipo: 'petsitter', chavePreco: 'petsitter', diarias: 1, duracaoMin: 1440, entrega: 'cuidador', valor: prestJoao.precos.petsitter, ...extra,
});
const diario = (pid) => collection(db, 'pedidos', pid, 'diario');
const reg = (extra = {}) => ({ prestadorId: joao, tutorId: maria, tipo: 'alimentacao', nota: 'Comeu tudo', criadoEm: serverTimestamp(), ...extra });
const tarefa = (i, extra = {}) => reg({ tipo: 'tarefa', tarefa: ROTINA[i], status: 'feito', nota: '', ...extra });
await login(demo('maria'));
await mustFail('rotina em passeio', () => criar({ rotina: ROTINA }));
await mustFail('rotina com 11 itens', () => criar(sitter({ rotina: Array.from({ length: 11 }, (_, i) => `Item ${i}`) })));
await mustFail('rotina com item curto demais', () => criar(sitter({ rotina: ['x'] })));
await mustFail('rotina com item repetido', () => criar(sitter({ rotina: ['Brincar', 'Brincar'] })));
let idSitter;
await mustPass('pet sitter com rotina', async () => {
  idSitter = await criar(sitter({ rotina: ROTINA }));
});
await logout();
await login(demo('joao'));
await ir('aceito', undefined, { pedidoId: idSitter });
await mustFail('diário antes da visita começar', () => setDoc(doc(diario(idSitter), 'tarefa_0'), tarefa(0)));
await ir('a_caminho', undefined, { pedidoId: idSitter });
const gpsSitter = () => ({ lat: -23.5614, lng: -46.6919, precisao: 8, em: serverTimestamp(), pontos: [{ lat: -23.5614, lng: -46.6919 }] });
await mustPass('cuidador compartilha a posição indo buscar o pet', () => setDoc(doc(db, 'pedidos', idSitter, 'rastro', 'atual'), gpsSitter()));
await checkIn(idSitter);
await ir('em_andamento', undefined, { pedidoId: idSitter });
await mustFail('GPS da hospedagem com o pet já na casa do cuidador', () => setDoc(doc(db, 'pedidos', idSitter, 'rastro', 'atual'), gpsSitter()));
await mustFail('hospedagem marcando item sem o dia', () => setDoc(doc(diario(idSitter), 'tarefa_0'), tarefa(0)));
await mustPass('cuidador marca item da rotina do dia', () => setDoc(doc(diario(idSitter), 'tarefa_0_0'), tarefa(0)));
await mustFail('cuidador remarca item da rotina', () => setDoc(doc(diario(idSitter), 'tarefa_0_0'), tarefa(0, { status: 'nao_feito', nota: 'Mudei de ideia' })));
await mustFail('item não feito sem motivo', () => setDoc(doc(diario(idSitter), 'tarefa_0_1'), tarefa(1, { status: 'nao_feito' })));
await mustPass('item não feito com motivo', () => setDoc(doc(diario(idSitter), 'tarefa_0_1'), tarefa(1, { status: 'nao_feito', nota: 'Sem água filtrada' })));
await mustFail('item com texto diferente da rotina', () => setDoc(doc(diario(idSitter), 'tarefa_0_2'), tarefa(2, { tarefa: 'Dar banho' })));
await mustFail('item fora da rotina', () => setDoc(doc(diario(idSitter), 'tarefa_0_5'), tarefa(0)));
await mustFail('item de um dia além das diárias', () => setDoc(doc(diario(idSitter), 'tarefa_1_0'), tarefa(0)));
await mustPass('registro livre', () => addDoc(diario(idSitter), reg()));
await mustFail('ocorrência sem descrição', () => addDoc(diario(idSitter), reg({ tipo: 'ocorrencia', nota: '' })));
await mustFail('registro livre com tipo inventado', () => addDoc(diario(idSitter), reg({ tipo: 'banho' })));
await mustFail('registro livre fingindo item da rotina', () => addDoc(diario(idSitter), reg({ tipo: 'tarefa', tarefa: 'Brincar', status: 'feito' })));
await mustFail('registro com horário inventado', () => addDoc(diario(idSitter), reg({ criadoEm: Timestamp.now() })));
const registros = await getDocs(diario(idSitter));
await mustFail('cuidador apaga registro', () => deleteDoc(registros.docs[0].ref));
await logout();
await login(demo('maria'));
await mustPass('tutora lê o diário', () => getDocs(diario(idSitter)));
await mustFail('tutora escreve no diário', () => addDoc(diario(idSitter), reg({ prestadorId: joao })));
await logout();
await login(demo('ana'));
await mustFail('terceiro lê o diário', () => getDocs(diario(idSitter)));
await logout();
await login(demo('joao'));
await ir('concluido', undefined, { pedidoId: idSitter });
await mustFail('registro depois de concluído', () => addDoc(diario(idSitter), reg()));
await logout();

// ---------- Pagamentos (só o servidor escreve) ----------
await login(demo('maria'));
await mustPass('lê a chave geral de pagamentos', () => getDoc(doc(db, 'config', 'pagamentos')));
await mustFail('tutora liga os pagamentos', () => setDoc(doc(db, 'config', 'pagamentos'), { ativo: false }));
await mustFail('tutora marca o pedido como pago', () => updateDoc(doc(db, 'pedidos', idSitter), { pagamento: 'pago' }));
await mustFail('tutora cria o próprio pagamento', () =>
  setDoc(doc(db, 'pagamentos', idSitter), { pedidoId: idSitter, tutorId: maria, prestadorId: joao, valor: 1, status: 'pago' }),
);
await mustFail('tutora grava o próprio CPF de pagador', () => setDoc(doc(db, 'pagadores', maria), { cpf: '52998224725' }));
await mustFail('tutora lê CPF de pagador de outro', () => getDoc(doc(db, 'pagadores', joao)));
await logout();
await login(demo('joao'));
await mustFail('prestador se dá conta de recebimento', () => updateDoc(doc(db, 'users', joao), { recebimentoOk: true }));
await mustFail('prestador grava o próprio recebedor', () => setDoc(doc(db, 'recebedores', joao), { recipientId: 'rp_falso' }));
await mustFail('prestador marca o pedido como pago', () => updateDoc(doc(db, 'pedidos', idSitter), { pagamento: 'pago' }));
await logout();
await login(demo('ana'));
await mustFail('terceiro lê recebedor de outro', () => getDoc(doc(db, 'recebedores', joao)));
await logout();

// ---------- Suporte ----------
const chamadoBase = (uid, extra = {}) => ({
  uid, nome: 'Maria Souza', papel: 'tutor', categoria: 'pedido', assunto: 'Teste das regras', status: 'aberto',
  ultimaMensagem: 'Olá', ultimoDe: 'usuario', criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
const abrir = (uid, extra) => {
  const ref = doc(collection(db, 'suporte'));
  const b = writeBatch(db);
  b.set(ref, chamadoBase(uid, extra));
  b.set(doc(collection(ref, 'mensagens')), { de: 'usuario', autorId: uid, texto: 'Olá, preciso de ajuda', criadoEm: serverTimestamp() });
  return b.commit().then(() => ref.id);
};
await login(demo('maria'));
let idChamado;
await mustFail('chamado já respondido', () => abrir(maria, { status: 'respondido' }));
await mustFail('chamado em nome de outro', () => abrir(joao));
await mustPass('tutora abre chamado', async () => {
  idChamado = await abrir(maria);
});
await mustPass('tutora responde no chamado', async () => {
  await addDoc(collection(db, 'suporte', idChamado, 'mensagens'), { de: 'usuario', autorId: maria, texto: 'Mais detalhes', criadoEm: serverTimestamp() });
  await updateDoc(doc(db, 'suporte', idChamado), { status: 'aberto', ultimaMensagem: 'Mais detalhes', ultimoDe: 'usuario', atualizadoEm: serverTimestamp() });
});
await mustFail('tutora se responde como equipe', () =>
  addDoc(collection(db, 'suporte', idChamado, 'mensagens'), { de: 'equipe', autorId: maria, texto: 'Resolvido!', criadoEm: serverTimestamp() }),
);
await mustFail('tutora marca como respondido', () =>
  updateDoc(doc(db, 'suporte', idChamado), { status: 'respondido', ultimoDe: 'equipe', ultimaMensagem: 'x', atualizadoEm: serverTimestamp() }),
);
await logout();
await login(demo('ana'));
await mustFail('terceiro lê chamado', () => getDoc(doc(db, 'suporte', idChamado)));
await mustFail('terceiro lê mensagens do chamado', () => getDocs(collection(db, 'suporte', idChamado, 'mensagens')));
await logout();
await login(demo('admin'));
await mustPass('admin vê a fila', () => getDocs(query(collection(db, 'suporte'), where('status', '==', 'aberto'))));
await mustPass('equipe responde', async () => {
  await addDoc(collection(db, 'suporte', idChamado, 'mensagens'), { de: 'equipe', autorId: admin, texto: 'Estamos vendo', criadoEm: serverTimestamp() });
  await updateDoc(doc(db, 'suporte', idChamado), { status: 'respondido', ultimaMensagem: 'Estamos vendo', ultimoDe: 'equipe', atualizadoEm: serverTimestamp() });
});
await mustFail('equipe escreve como usuário', () =>
  addDoc(collection(db, 'suporte', idChamado, 'mensagens'), { de: 'usuario', autorId: admin, texto: 'x', criadoEm: serverTimestamp() }),
);
await logout();
await login(demo('maria'));
await mustPass('tutora encerra o chamado', () => updateDoc(doc(db, 'suporte', idChamado), { status: 'encerrado', atualizadoEm: serverTimestamp() }));
await mustPass('tutora apaga o chamado (exclusão de conta)', async () => {
  const msgs = await getDocs(collection(db, 'suporte', idChamado, 'mensagens'));
  await Promise.all(msgs.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'suporte', idChamado));
});
await mustFail('pedido com substituiDe gigante', () => criar({ substituiDe: 'x'.repeat(41) }));
await logout();

// ---------- Pet shop cadastrado pelo dono ----------
const lojaBase = (dono, extra = {}) => ({
  donoId: dono, nome: 'Loja Teste das Regras', endereco: 'Rua Teste, 10 - Pinheiros, São Paulo/SP', cep: '05422-001',
  bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP', telefone: '(11) 97777-6666', cnpj: '', descricao: '', horario: 'Seg a sáb',
  semana: { 0: null, 1: { inicio: '08:00', fim: '18:00' }, 6: { inicio: '08:00', fim: '14:00' } },
  servicos: { banho: 5000, unhas: 2000 }, status: 'pendente', avaliacao: 0, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
const lojaUid = await login(demo('loja'));
const lojaRef = doc(db, 'petShops', lojaUid);
// A conta demo pode ter uma loja de verdade (cadastrada à mão para testar o app): guarda e devolve no fim.
const lojaOriginal = (await getDoc(lojaRef)).data() ?? null;
await deleteDoc(lojaRef).catch(() => {});
await mustFail('loja já aprovada pelo dono', () => setDoc(lojaRef, lojaBase(lojaUid, { status: 'aprovado' })));
await mustFail('loja com nota inventada', () => setDoc(lojaRef, lojaBase(lojaUid, { avaliacao: 5 })));
await mustFail('loja com serviço inexistente', () => setDoc(lojaRef, lojaBase(lojaUid, { servicos: { massagem: 100 } })));
await mustFail('loja com preço negativo', () => setDoc(lojaRef, lojaBase(lojaUid, { servicos: { banho: -1 } })));
await mustFail('loja com dia da semana inexistente', () => setDoc(lojaRef, lojaBase(lojaUid, { semana: { 9: { inicio: '08:00', fim: '18:00' } } })));
await mustFail('loja com foto acima de 200 KB', () => setDoc(lojaRef, lojaBase(lojaUid, { foto: 'data:image/jpeg;base64,' + 'A'.repeat(200_001) })));
await mustFail('loja com CNPJ errado', () => setDoc(lojaRef, lojaBase(lojaUid, { cnpj: '123' })));
await mustFail('loja em nome de outro', () => setDoc(doc(db, 'petShops', maria), lojaBase(maria)));
await mustPass('dono cadastra a loja (pendente)', () => setDoc(lojaRef, lojaBase(lojaUid)));
await mustFail('dono aprova a própria loja', () => updateDoc(lojaRef, { status: 'aprovado' }));
await logout();
await login(demo('maria'));
await mustFail('tutora cadastra pet shop', () => setDoc(doc(db, 'petShops', maria), lojaBase(maria)));
await mustFail('tutora edita loja alheia', () => updateDoc(doc(db, 'petShops', lojaUid), { servicos: { banho: 1 } }));
await mustFail('transporte para loja em análise', () =>
  criar({
    tipo: 'transporte', chavePreco: 'transporte', duracaoMin: null, valor: prestJoao.precos.transporte,
    petShopId: lojaUid, petShopNome: 'Loja Teste das Regras', servicoPetShop: 'banho', valorPetShop: 5000,
  }),
);
await logout();
await login(demo('admin'));
await mustPass('admin aprova a loja', () => updateDoc(doc(db, 'petShops', lojaUid), { status: 'aprovado' }));
await logout();
await login(demo('loja'));
await mustPass('dono muda preço sem nova análise', () => updateDoc(lojaRef, { servicos: { banho: 5500, unhas: 2000 } }));
await mustPass('dono troca a foto sem nova análise', () => updateDoc(lojaRef, { foto: 'data:image/jpeg;base64,AAAA' }));
await mustPass('dono ajusta o enquadramento da foto', () => updateDoc(lojaRef, { fotoAjuste: { x: 0.4, y: 0.6, zoom: 1.6 } }));
await mustFail('enquadramento fora do limite', () => updateDoc(lojaRef, { fotoAjuste: { x: 2, y: 0.5, zoom: 9 } }));
await mustPass('dono grava a coordenada da loja', () => updateDoc(lojaRef, { geo: { lat: -23.56, lng: -46.69 } }));
await mustFail('coordenada da loja fora do mapa', () => updateDoc(lojaRef, { geo: { lat: 200, lng: 0 } }));
await mustFail('coordenada da loja com campo extra', () => updateDoc(lojaRef, { geo: { lat: -23.5, lng: -46.6, rua: 'x' } }));
await mustFail('serviço próprio sem nome', () => updateDoc(lojaRef, { servicos: { banho: 5500, unhas: 2000, p2: 1000 }, nomesProprios: {} }));
await mustFail('serviço próprio com id fora da lista', () => updateDoc(lojaRef, { servicos: { banho: 5500, p9: 1000 }, nomesProprios: { p9: 'Spa' } }));
await mustFail('nome de serviço próprio longo demais', () => updateDoc(lojaRef, { servicos: { banho: 5500, p1: 3000 }, nomesProprios: { p1: 'x'.repeat(41) } }));
await mustPass('dono cria um serviço próprio', () => updateDoc(lojaRef, { servicos: { banho: 5500, unhas: 2000, p1: 3000 }, nomesProprios: { p1: 'Hidratação' } }));
await logout();

// Painel da loja: o dono vê os transportes para a loja e marca início e fim do serviço.
await login(demo('maria'));
const paraLoja = {
  tipo: 'transporte', chavePreco: 'transporte', duracaoMin: null, valor: prestJoao.precos.transporte,
  petShopId: lojaUid, petShopNome: 'Loja Teste das Regras', servicoPetShop: 'banho', valorPetShop: 5500,
};
await mustFail('transporte apontando outro dono para a loja', () => criar({ ...paraLoja, petShopDonoId: maria }));
await mustFail('passeio com dono de loja', () => criar({ petShopDonoId: lojaUid }));
let idLoja;
await mustPass('transporte para loja com dono', async () => {
  idLoja = await criar({ ...paraLoja, petShopDonoId: lojaUid });
});
const comProprio = { ...paraLoja, petShopDonoId: lojaUid, servicosExtras: ['p1'], valorPetShop: 8500 };
await mustFail('serviço próprio com nome trocado no pedido', () => criar({ ...comProprio, nomesServicos: { p1: 'Outro nome' } }));
await mustFail('serviço próprio sem o nome no pedido', () => criar(comProprio));
await mustPass('transporte com serviço próprio da loja', async () => {
  const idProprio = await criar({ ...comProprio, nomesServicos: { p1: 'Hidratação' } });
  await ir('cancelado', undefined, { pedidoId: idProprio });
});

// Agendamento direto na loja (o tutor leva o pet, sem motorista).
const amanha = Timestamp.fromMillis(Date.now() + 86_400_000);
const agendamento = (extra = {}) => ({
  tutorId: maria, tutorNome: tutor.nome, petShopId: lojaUid, petShopDonoId: lojaUid, petShopNome: 'Loja Teste das Regras',
  petId: pet.id, pet: { nome: pet.nome, especie: pet.especie }, servicoPetShop: 'banho', servicosExtras: ['p1'], nomesServicos: { p1: 'Hidratação' },
  valorPetShop: 8500, agendadoPara: amanha, observacoes: '', status: 'agendado', tempos: { agendado: serverTimestamp() }, criadoEm: serverTimestamp(), ...extra,
});
const agRef = doc(collection(db, 'agendamentosLoja'));
await mustFail('agendamento na loja com preço errado', () => setDoc(doc(collection(db, 'agendamentosLoja')), agendamento({ valorPetShop: 100 })));
await mustFail('agendamento na loja no passado', () => setDoc(doc(collection(db, 'agendamentosLoja')), agendamento({ agendadoPara: Timestamp.fromMillis(Date.now() - 3600_000) })));
await mustFail('agendamento já em andamento', () => setDoc(doc(collection(db, 'agendamentosLoja')), agendamento({ status: 'no_petshop' })));
await mustFail('agendamento com nome de serviço trocado', () => setDoc(doc(collection(db, 'agendamentosLoja')), agendamento({ nomesServicos: { p1: 'Spa' } })));
await mustPass('tutora agenda direto na loja (leva o pet)', () => setDoc(agRef, agendamento()));
const contatoAg = doc(db, 'agendamentosLoja', agRef.id, 'privado', 'contato');
await mustFail('telefone do agendamento em nome de outro', () => setDoc(contatoAg, { tutorId: joao, telefone: '44999990000' }));
await mustPass('tutora deixa o telefone para a loja', () => setDoc(contatoAg, { tutorId: maria, telefone: '44999990000' }));
const agEtapa = (status, extra = {}) => ({ status, [`tempos.${status}`]: serverTimestamp(), ...extra });
await mustFail('tutora marca que o pet chegou', () => updateDoc(agRef, agEtapa('no_petshop')));
await logout();
await login(demo('joao'));
await mustFail('outro usuário lê o agendamento', () => getDoc(doc(db, 'agendamentosLoja', agRef.id)));
await logout();
await login(demo('loja'));
const agLoja = doc(db, 'agendamentosLoja', agRef.id);
await mustPass('loja lê o agendamento', () => getDoc(agLoja));
await mustPass('loja lê o telefone do tutor (agendamento ativo)', () => getDoc(doc(db, 'agendamentosLoja', agRef.id, 'privado', 'contato')));
// Pausa da agenda: nada para antes do fim da pausa.
await mustPass('loja pausa a agenda por 3 dias', () =>
  updateDoc(lojaRef, { pausadoAte: Timestamp.fromMillis(Date.now() + 3 * 86_400_000), pausaMotivo: 'Feriado' }),
);
await logout();
await login(demo('maria'));
await mustFail('tutora agenda durante a pausa', () => setDoc(doc(collection(db, 'agendamentosLoja')), agendamento()));
await mustPass('tutora agenda depois da pausa', async () => {
  const r = doc(collection(db, 'agendamentosLoja'));
  await setDoc(r, agendamento({ agendadoPara: Timestamp.fromMillis(Date.now() + 4 * 86_400_000) }));
  await updateDoc(r, agEtapa('cancelado', { canceladoPor: 'tutor' }));
});
await logout();
await login(demo('loja'));
await mustFail('pausa com data inválida', () => updateDoc(lojaRef, { pausadoAte: 'amanhã' }));
await mustPass('loja reabre a agenda', () => updateDoc(lojaRef, { pausadoAte: null, pausaMotivo: '' }));
await mustFail('loja pula para concluído', () => updateDoc(agLoja, agEtapa('concluido')));
await mustPass('loja marca que o pet chegou', () => updateDoc(agLoja, agEtapa('no_petshop')));
await mustPass('loja inicia o serviço', () => updateDoc(agLoja, agEtapa('servico_iniciado')));
await mustPass('loja manda foto do serviço (agendamento)', () => addDoc(collection(db, 'agendamentosLoja', agRef.id, 'fotos'), foto(lojaUid)));
await mustFail('loja manda foto em nome de outro (agendamento)', () => addDoc(collection(db, 'agendamentosLoja', agRef.id, 'fotos'), foto(maria)));
let avisoAg;
await mustPass('loja avisa a tutora pelo agendamento', async () => {
  avisoAg = await addDoc(collection(db, 'notificacoes'), {
    paraUid: maria, deUid: lojaUid, tipo: 'foto', titulo: 'Foto', corpo: 'Teste', url: '/agendamento-loja/x', lida: false,
    criadoEm: serverTimestamp(), agendamentoId: agRef.id,
  });
});
await mustFail('aviso com agendamento e pedido juntos', () =>
  addDoc(collection(db, 'notificacoes'), {
    paraUid: maria, deUid: lojaUid, tipo: 'foto', titulo: 'x', corpo: 'x', url: '/', lida: false, criadoEm: serverTimestamp(), agendamentoId: agRef.id, pedidoId: 'x',
  }),
);
await logout();
await login(demo('maria'));
await mustFail('tutora cancela com o pet já na loja', () => updateDoc(doc(db, 'agendamentosLoja', agRef.id), agEtapa('cancelado', { canceladoPor: 'tutor' })));
await mustPass('tutora vê as fotos da loja (agendamento)', () => getDocs(collection(db, 'agendamentosLoja', agRef.id, 'fotos')));
await mustFail('tutora manda foto no agendamento', () => addDoc(collection(db, 'agendamentosLoja', agRef.id, 'fotos'), foto(maria)));
if (avisoAg) await deleteDoc(doc(db, 'notificacoes', avisoAg.id));
const agCancelar = doc(collection(db, 'agendamentosLoja'));
await mustPass('tutora agenda outro horário', () => setDoc(agCancelar, agendamento({ agendadoPara: Timestamp.fromMillis(Date.now() + 2 * 86_400_000) })));
await mustFail('tutora cancela em nome da loja', () => updateDoc(agCancelar, agEtapa('cancelado', { canceladoPor: 'loja' })));
await mustPass('tutora cancela antes de levar', () => updateDoc(agCancelar, agEtapa('cancelado', { canceladoPor: 'tutor' })));
await logout();
if (idLoja) {
  await login(demo('joao'));
  const crlv = (await getDoc(doc(db, 'verificacaoDocs', `${joao}_crlv`))).data()?.veiculo;
  await ir('aceito', undefined, { pedidoId: idLoja, campos: { veiculo: { modelo: crlv.modelo, cor: crlv.cor, placa: crlv.placa } } });
  await logout();
  await login(demo('loja'));
  const irLoja = (status) => updateDoc(doc(db, 'pedidos', idLoja), { status, [`tempos.${status}`]: serverTimestamp() });
  await mustPass('loja lê o pedido para ela', () => getDoc(doc(db, 'pedidos', idLoja)));
  await mustPass('loja lista os pedidos dela', () => getDocs(query(collection(db, 'pedidos'), where('petShopDonoId', '==', lojaUid))));
  await mustFail('loja lista pedidos da tutora', () => getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', maria))));
  await mustFail('loja lê endereço da tutora', () => getDoc(doc(db, 'pedidoPrivado', idLoja)));
  await mustFail('loja inicia serviço antes do pet chegar', () => irLoja('servico_iniciado'));
  await mustFail('loja manda foto antes do pet chegar', () => addDoc(collection(db, 'pedidos', idLoja, 'fotos'), foto(lojaUid)));
  await mustFail('loja marca motorista a caminho', () => irLoja('a_caminho'));
  await logout();
  await login(demo('joao'));
  await ir('a_caminho', undefined, { pedidoId: idLoja });
  await checkIn(idLoja);
  await mustFail('motorista volta etapa (levando → a caminho)', () => updateDoc(doc(db, 'pedidos', idLoja), { status: 'aceito', 'tempos.aceito': serverTimestamp() }));
  await ir('em_andamento', undefined, { pedidoId: idLoja });
  await ir('no_petshop', undefined, { pedidoId: idLoja });
  await logout();
  await login(demo('loja'));
  await mustFail('loja muda o valor do pedido', () => updateDoc(doc(db, 'pedidos', idLoja), { valorPetShop: 1 }));
  await mustPass('loja: serviço iniciado', () => irLoja('servico_iniciado'));
  await mustPass('loja manda foto do pet no transporte', () => addDoc(collection(db, 'pedidos', idLoja, 'fotos'), foto(lojaUid)));
  await mustPass('loja vê as fotos do transporte', () => getDocs(collection(db, 'pedidos', idLoja, 'fotos')));
  await mustPass('loja: pet pronto', () => irLoja('pronto_retorno'));
  await mustFail('loja marca retorno (é do motorista)', () => irLoja('retornando'));
  let avisoLoja;
  await mustPass('loja avisa a tutora pelo pedido', async () => {
    avisoLoja = await addDoc(collection(db, 'notificacoes'), {
      paraUid: maria, deUid: lojaUid, tipo: 'status', titulo: 'Pronto', corpo: 'Teste', url: '/pedido/x', lida: false,
      criadoEm: serverTimestamp(), pedidoId: idLoja,
    });
  });
  await mustFail('loja avisa a tutora por pedido alheio', () =>
    addDoc(collection(db, 'notificacoes'), {
      paraUid: maria, deUid: lojaUid, tipo: 'status', titulo: 'x', corpo: 'x', url: '/', lida: false, criadoEm: serverTimestamp(), pedidoId: id,
    }),
  );
  await logout();
  await mustPass('tutora lê o token de push da loja', async () => {
    await login(demo('maria'));
    await getDoc(doc(db, 'pushTokens', lojaUid));
  });
  if (avisoLoja) await deleteDoc(doc(db, 'notificacoes', avisoLoja.id));
  await logout();
  // Fecha o pedido de teste (retorno e conclusão pelo motorista).
  await login(demo('joao'));
  await ir('retornando', undefined, { pedidoId: idLoja });
  await ir('concluido', undefined, { pedidoId: idLoja });
  await logout();

  // Avaliação da loja: avaliacoesLoja/{pedido} + média da loja no mesmo batch.
  await login(demo('maria'));
  const lojaAntes = (await getDoc(lojaRef)).data();
  const nAntes = lojaAntes.avaliacoes ?? 0;
  const avaliacaoLoja = (pedidoId, extra = {}) => ({
    tutorId: maria, tutorNome: tutor.nome, petShopId: lojaUid, nota: 4, comentario: 'Banho caprichado', criadoEm: serverTimestamp(), ...extra,
  });
  const avaliarLoja = (pedidoId, { nota = 4, media = 4, n = nAntes + 1, comMedia = true } = {}) => {
    const b = writeBatch(db);
    b.set(doc(db, 'avaliacoesLoja', pedidoId), avaliacaoLoja(pedidoId, { nota }));
    if (comMedia) b.update(doc(db, 'petShops', lojaUid), { avaliacao: media, avaliacoes: n, ultimaReview: pedidoId });
    return b.commit();
  };
  await mustFail('avalia a loja sem atualizar a média', () => avaliarLoja(idLoja, { comMedia: false }));
  await mustFail('muda a média da loja sem avaliar', () => updateDoc(doc(db, 'petShops', lojaUid), { avaliacao: 5, avaliacoes: nAntes + 1, ultimaReview: idLoja }));
  await mustFail('avalia a loja contando 2 de uma vez', () => avaliarLoja(idLoja, { n: nAntes + 2 }));
  await mustFail('avalia a loja por um passeio', () => avaliarLoja(id));
  await mustFail('avaliação de loja com nota 6', () => avaliarLoja(idLoja, { nota: 6 }));
  await mustPass('tutora avalia a loja do transporte concluído', () => avaliarLoja(idLoja));
  await mustFail('tutora avalia a loja de novo', () => avaliarLoja(idLoja, { n: nAntes + 2 }));
  await mustPass('avaliações da loja são públicas', () => getDocs(query(collection(db, 'avaliacoesLoja'), where('petShopId', '==', lojaUid))));
  await logout();
  await login(demo('loja'));
  await mustFail('dono muda a própria nota', () => updateDoc(doc(db, 'petShops', lojaUid), { avaliacao: 5 }));
  await mustFail('dono apaga avaliação ruim', () => deleteDoc(doc(db, 'avaliacoesLoja', idLoja)));
  await mustFail('dono muda a nota ao responder', () => updateDoc(doc(db, 'avaliacoesLoja', idLoja), { nota: 5, resposta: 'Obrigado!', respondidoEm: serverTimestamp() }));
  await mustPass('dono responde a avaliação', () => updateDoc(doc(db, 'avaliacoesLoja', idLoja), { resposta: 'Obrigado pela visita!', respondidoEm: serverTimestamp() }));
  await mustPass('dono apaga a resposta', () => updateDoc(doc(db, 'avaliacoesLoja', idLoja), { resposta: deleteField(), respondidoEm: deleteField() }));
  await logout();
  await login(demo('joao'));
  await mustFail('outro usuário responde pela loja', () => updateDoc(doc(db, 'avaliacoesLoja', idLoja), { resposta: 'Fake', respondidoEm: serverTimestamp() }));
  await logout();
  await login(demo('admin'));
  await deleteDoc(doc(db, 'avaliacoesLoja', idLoja)).catch(() => {});
  await logout();
}
await login(demo('loja'));
await mustFail('dono muda o nome mantendo aprovada', () => updateDoc(lojaRef, { nome: 'Outra Loja' }));
await mustPass('dono muda o nome e volta para análise', () => updateDoc(lojaRef, { nome: 'Outra Loja', status: 'pendente' }));
await mustPass('dono apaga a loja', () => deleteDoc(lojaRef));
await logout();
if (lojaOriginal) {
  await login(demo('admin'));
  await setDoc(doc(db, 'petShops', lojaUid), lojaOriginal);
  await logout();
  console.log('(loja da conta demo restaurada)');
}

// ---------- Central de notificações ----------
const notif = (de, para, extra = {}) => ({
  paraUid: para, deUid: de, tipo: 'diario', titulo: 'Teste das regras', corpo: 'Aviso de teste', url: `/pedido/${idSitter}`,
  lida: false, criadoEm: serverTimestamp(), pedidoId: idSitter, ...extra,
});
const cidMJ = [maria, joao].sort().join('_');
const semRef = (n) => { const { pedidoId, ...resto } = n; return resto; };
await login(demo('joao'));
let idNotif;
await mustPass('prestador notifica a tutora do pedido', async () => {
  idNotif = (await addDoc(collection(db, 'notificacoes'), notif(joao, maria))).id;
});
await mustFail('notifica quem não é do pedido', () => addDoc(collection(db, 'notificacoes'), notif(joao, ana)));
await mustFail('notificação em nome de outro', () => addDoc(collection(db, 'notificacoes'), notif(maria, joao)));
await mustFail('notificação sem pedido nem conversa', () => addDoc(collection(db, 'notificacoes'), semRef(notif(joao, maria))));
await mustFail('notificação com link externo', () => addDoc(collection(db, 'notificacoes'), notif(joao, maria, { url: 'https://golpe.example' })));
await mustFail('notificação já lida', () => addDoc(collection(db, 'notificacoes'), notif(joao, maria, { lida: true })));
const msgRef = doc(db, 'notificacoes', `msg_${cidMJ}_${maria}`);
const avisoMsg = (texto) => semRef(notif(joao, maria, { tipo: 'mensagem', corpo: texto, url: `/chat/${cidMJ}`, conversaId: cidMJ }));
await mustPass('aviso de mensagem da conversa', () => setDoc(msgRef, avisoMsg('Oi')));
await mustPass('nova mensagem reescreve o aviso', () => setDoc(msgRef, avisoMsg('Chegando')));
await mustFail('aviso de mensagem com id de outra conversa', () => setDoc(doc(db, 'notificacoes', `msg_outra_${maria}`), avisoMsg('Oi')));
await mustFail('prestador lê notificação da tutora', () => getDoc(doc(db, 'notificacoes', idNotif)));
await logout();
await login(demo('ana'));
await mustFail('terceiro lista notificações da tutora', () => getDocs(query(collection(db, 'notificacoes'), where('paraUid', '==', maria))));
await logout();
await login(demo('maria'));
await mustPass('tutora lista as próprias notificações', () =>
  getDocs(query(collection(db, 'notificacoes'), where('paraUid', '==', maria), orderBy('criadoEm', 'desc'), limit(60))),
);
await mustPass('tutora marca como lida', () => updateDoc(doc(db, 'notificacoes', idNotif), { lida: true }));
await mustFail('tutora muda o texto da notificação', () => updateDoc(doc(db, 'notificacoes', idNotif), { titulo: 'Editado' }));
await mustFail('tutora marca de volta como não lida', () => updateDoc(doc(db, 'notificacoes', idNotif), { lida: false }));
await mustPass('tutora apaga notificação', () => deleteDoc(doc(db, 'notificacoes', idNotif)));
await deleteDoc(doc(db, 'notificacoes', `msg_${cidMJ}_${maria}`));
await logout();
await login(demo('admin'));
let idAdmin;
await mustPass('admin notifica sem pedido (documento)', async () => {
  idAdmin = (await addDoc(collection(db, 'notificacoes'), semRef(notif(admin, carlos, { tipo: 'documento', url: '/documentos' })))).id;
});
await logout();
await login(demo('carlos'));
if (idAdmin) await deleteDoc(doc(db, 'notificacoes', idAdmin));
await logout();

// ---------- Favoritos ----------
await login(demo('maria'));
await mustPass('tutor favorita prestador', () => setDoc(doc(db, 'favoritos', maria), { ids: arrayUnion(joao) }, { merge: true }));
await mustPass('tutor lê os próprios favoritos', () => getDoc(doc(db, 'favoritos', maria)));
await mustFail('favoritos com campo extra', () => setDoc(doc(db, 'favoritos', maria), { ids: [joao], publico: true }));
await mustFail('mexe nos favoritos de outro', () => setDoc(doc(db, 'favoritos', ana), { ids: [joao] }));
await logout();
await login(demo('joao'));
await mustFail('prestador lê favoritos da tutora', () => getDoc(doc(db, 'favoritos', maria)));
await logout();

// ---------- Tokens de push ----------
const TOKEN = 'ExponentPushToken[teste-regras]';
await login(demo('joao'));
await mustPass('prestador salva o próprio token', () => setDoc(doc(db, 'pushTokens', joao), { tokens: [TOKEN] }));
await mustFail('token com campo extra', () => setDoc(doc(db, 'pushTokens', joao), { tokens: [], admin: true }));
await logout();
await login(demo('maria'));
await mustPass('tutora lê token de quem tem conversa com ela', () => getDoc(doc(db, 'pushTokens', joao)));
await mustFail('tutora sobrescreve token de outro', () => setDoc(doc(db, 'pushTokens', joao), { tokens: [] }));
await mustFail('tutora lê token de quem não tem conversa com ela', () => getDoc(doc(db, 'pushTokens', carlos)));
await logout();
await login(demo('admin'));
await mustPass('admin lê token (aviso de documento)', () => getDoc(doc(db, 'pushTokens', joao)));
await logout();
await login(demo('joao'));
await setDoc(doc(db, 'pushTokens', joao), { tokens: [] }); // não deixa token falso
await logout();

// ---------- Relatos de problema ----------
const relato = (autorId, extra = {}) => ({
  pedidoId: id,
  autorId,
  autorNome: autorId === maria ? tutor.nome : prestJoao.nome,
  papelAutor: autorId === maria ? 'tutor' : 'prestador',
  contraId: autorId === maria ? joao : maria,
  contraNome: autorId === maria ? prestJoao.nome : tutor.nome,
  categoria: autorId === maria ? 'atraso' : 'pet_agressivo',
  descricao: 'Chegou 40 minutos depois do combinado.',
  status: 'aberto',
  criadoEm: serverTimestamp(),
  ...extra,
});
const relatoRef = (uid) => doc(db, 'problemas', `${id}_${uid}`);
await login(demo('maria'));
await mustFail('tutora relata com categoria de prestador', () => setDoc(relatoRef(maria), relato(maria, { categoria: 'pet_agressivo' })));
await mustFail('tutora relata com categoria que não existe', () => setDoc(relatoRef(maria), relato(maria, { categoria: 'inventada' })));
await mustFail('relato curto demais', () => setDoc(relatoRef(maria), relato(maria, { descricao: 'ruim' })));
await mustFail('relato com nome da outra parte falso', () => setDoc(relatoRef(maria), relato(maria, { contraNome: 'Fulano' })));
await mustFail('relato já resolvido', () => setDoc(relatoRef(maria), relato(maria, { status: 'resolvido' })));
await mustFail('relato em nome de outra pessoa', () => setDoc(relatoRef(joao), relato(maria)));
await mustPass('tutora relata problema no pedido', () => setDoc(relatoRef(maria), relato(maria)));
await mustFail('tutora relata de novo no mesmo pedido', () => setDoc(relatoRef(maria), relato(maria, { descricao: 'Outro relato sobre o mesmo pedido.' })));
await mustFail('tutora marca o próprio relato como resolvido', () => updateDoc(relatoRef(maria), { status: 'resolvido', resposta: 'ok', analisadoEm: serverTimestamp() }));
await mustPass('tutora lê o próprio relato', () => getDoc(relatoRef(maria)));
await logout();
await login(demo('ana'));
await mustFail('quem não participou do pedido relata', () =>
  setDoc(doc(db, 'problemas', `${id}_${ana}`), relato(maria, { autorId: ana })),
);
await logout();
await login(demo('joao'));
await mustFail('prestador lê o relato da tutora', () => getDoc(relatoRef(maria)));
await mustFail('prestador lista relatos', () => getDocs(query(collection(db, 'problemas'), where('status', '==', 'aberto'))));
await mustPass('prestador relata problema no mesmo pedido', () => setDoc(relatoRef(joao), relato(joao)));
await mustPass('prestador lista os próprios relatos (minhas denúncias)', () => getDocs(query(collection(db, 'problemas'), where('autorId', '==', joao))));
await mustFail('prestador lista os relatos da tutora', () => getDocs(query(collection(db, 'problemas'), where('autorId', '==', maria))));
await logout();
await login(demo('admin'));
await mustPass('admin lista relatos pendentes', () => getDocs(query(collection(db, 'problemas'), where('status', 'in', ['aberto', 'em_analise']))));
await mustFail('admin resolve sem resposta', () => updateDoc(relatoRef(maria), { status: 'resolvido', analisadoEm: serverTimestamp() }));
await mustFail('admin muda o texto do relato', () => updateDoc(relatoRef(maria), { descricao: 'Nada aconteceu, tudo certo.' }));
await mustPass('admin coloca em análise', () => updateDoc(relatoRef(maria), { status: 'em_analise', analisadoEm: serverTimestamp() }));
await mustPass('admin resolve com resposta', () =>
  updateDoc(relatoRef(maria), { status: 'resolvido', resposta: 'Conversamos com o prestador.', analisadoEm: serverTimestamp() }),
);
// Não deixa relato de teste na fila do admin.
await deleteDoc(relatoRef(maria));
await deleteDoc(relatoRef(joao));
await logout();

// ---------- Pedido sem resposta (48 h ou horário do serviço) ----------
await login(demo('maria'));
let idFuturo;
await mustPass('tutora cria passeio para daqui a 40 dias', async () => {
  idFuturo = await criar();
});
await mustFail('expira antes do prazo', () => ir('expirado', undefined, { pedidoId: idFuturo }));
await ir('cancelado', undefined, { pedidoId: idFuturo });
let idVencido;
await mustPass('tutora cria passeio cujo horário já passou', async () => {
  idVencido = await criar({ agendadoPara: Timestamp.fromMillis(Date.now() - 30 * 60_000) });
});
await mustFail('expira sem contar no perfil', () => ir('expirado', undefined, { pedidoId: idVencido, stats: false }));
await mustFail('expira sem liberar o horário', () => ir('expirado', undefined, { pedidoId: idVencido, liberar: false }));
await mustFail('expira contando 2', () => ir('expirado', undefined, { pedidoId: idVencido, extra: 2 }));
await mustPass('tutora expira pedido vencido (+1 sem resposta)', () => ir('expirado', undefined, { pedidoId: idVencido }));
await mustFail('reaproveita a marca da expiração', () =>
  updateDoc(doc(db, 'users', joao), { semResposta: increment(1), statsPedido: `${idVencido}:expirado` }),
);
await mustFail('tutora reabre pedido expirado', () => ir('cancelado', undefined, { pedidoId: idVencido }));
await logout();
await login(demo('joao'));
await mustFail('prestador zera o próprio "sem resposta"', () => updateDoc(doc(db, 'users', joao), { semResposta: 0 }));
await mustFail('prestador aceita pedido expirado', () => ir('aceito', undefined, { pedidoId: idVencido }));

// ---------- Espécie e porte atendidos ----------
await mustFail('atende lista vazia de espécies', () => updateDoc(doc(db, 'users', joao), { especies: [] }));
await mustFail('espécie inválida', () => updateDoc(doc(db, 'users', joao), { especies: ['dragao'] }));
await mustFail('porte inválido', () => updateDoc(doc(db, 'users', joao), { portes: ['gigante'] }));
const outraEspecie = ['cachorro', 'gato', 'outro'].find((e) => e !== pet.especie);
const outroPorte = ['pequeno', 'medio', 'grande'].find((x) => x !== pet.porte);
await mustPass('prestador passa a atender só outra espécie', () => updateDoc(doc(db, 'users', joao), { especies: [outraEspecie] }));
await logout();
await login(demo('maria'));
await mustFail(`pedido de ${pet.especie} para quem não atende a espécie`, () => criar());
await logout();
await login(demo('joao'));
await mustPass('prestador atende todas as espécies, só outro porte', () =>
  updateDoc(doc(db, 'users', joao), { especies: deleteField(), portes: [outroPorte] }),
);
await logout();
await login(demo('maria'));
await mustFail(`pedido de porte ${pet.porte} para quem não atende o porte`, () => criar());
await logout();
await login(demo('joao'));
await mustPass('prestador volta a atender todos', () => updateDoc(doc(db, 'users', joao), { portes: deleteField() }));
await logout();

// ---------- Vários pets, centro do bairro e GPS ao vivo ----------
await login(demo('joao'));
const precosJoao = (await getDoc(doc(db, 'users', joao))).data().precos;
const PET_EXTRA = 1500;
await mustFail('preço com chave desconhecida', () => updateDoc(doc(db, 'users', joao), { precos: { ...precosJoao, gorjeta: 5 } }));
await mustPass('prestador cobra pet adicional', () => updateDoc(doc(db, 'users', joao), { precos: { ...precosJoao, petExtra: PET_EXTRA } }));
await mustFail('geo do perfil com rua', () => updateDoc(doc(db, 'users', joao), { geo: { lat: -23.56, lng: -46.69, rua: 'Rua X' } }));
await mustFail('geo fora do planeta', () => updateDoc(doc(db, 'users', joao), { geo: { lat: 123, lng: -46.69 } }));
await mustPass('prestador salva o centro do bairro', () => updateDoc(doc(db, 'users', joao), { geo: { lat: -23.5614, lng: -46.6919 } }));
await logout();

await login(demo('maria'));
const { id: _ignorado, ...dadosPet } = pet;
const petMel = await addDoc(collection(db, 'pets'), { ...dadosPet, nome: 'Mel (teste)', foto: null });
const resumoMel = { ...pedidoBase().pet, nome: 'Mel (teste)' };
const valor2 = prestJoao.precos.passeio60 + PET_EXTRA;
await mustFail('2 pets cobrando como 1', () => criar({ outrosPetIds: [petMel.id], outrosPets: [resumoMel] }));
await mustFail('o mesmo pet duas vezes', () => criar({ outrosPetIds: [pet.id], outrosPets: [resumoMel], valor: valor2 }));
await mustFail('pet inexistente junto', () => criar({ outrosPetIds: ['nao-existe'], outrosPets: [resumoMel], valor: valor2 }));
await mustFail('lista de pets sem o resumo', () => criar({ outrosPetIds: [petMel.id], valor: valor2 }));
await mustFail('4 pets no mesmo passeio', () =>
  criar({ outrosPetIds: [petMel.id, 'a', 'b'], outrosPets: [resumoMel, resumoMel, resumoMel], valor: prestJoao.precos.passeio60 + 3 * PET_EXTRA }),
);
let idDois;
await mustPass('passeio com 2 pets e preço certo', async () => {
  idDois = await criar({ outrosPetIds: [petMel.id], outrosPets: [resumoMel], valor: valor2 });
});
if (idDois) await ir('cancelado', undefined, { pedidoId: idDois });
await deleteDoc(petMel);

// GPS ao vivo: pedido normal até "a caminho".
let idRastro;
await mustPass('tutora cria passeio para testar o GPS', async () => {
  idRastro = await criar();
});
await logout();
const rastroRef = () => doc(db, 'pedidos', idRastro, 'rastro', 'atual');
const rastroOk = (extra = {}) => ({ lat: -23.5614, lng: -46.6919, precisao: 8, em: serverTimestamp(), pontos: [{ lat: -23.5614, lng: -46.6919 }], ...extra });
await login(demo('joao'));
await mustFail('GPS antes de aceitar', () => setDoc(rastroRef(), rastroOk()));
await ir('aceito', undefined, { pedidoId: idRastro });
await ir('a_caminho', undefined, { pedidoId: idRastro });
await mustFail('GPS com campo extra', () => setDoc(rastroRef(), rastroOk({ velocidade: 3 })));
await mustFail('GPS com horário falso', () => setDoc(rastroRef(), rastroOk({ em: Timestamp.fromMillis(Date.now() - 600_000) })));
await mustFail('GPS em outro documento', () => setDoc(doc(db, 'pedidos', idRastro, 'rastro', 'historico'), rastroOk()));
await mustPass('prestador compartilha a posição a caminho', () => setDoc(rastroRef(), rastroOk()));
await mustPass('prestador atualiza a posição', () => setDoc(rastroRef(), rastroOk({ lat: -23.562, pontos: [{ lat: -23.5614, lng: -46.6919 }, { lat: -23.562, lng: -46.6919 }] })));
await logout();
await login(demo('maria'));
await mustPass('tutora vê o prestador no mapa', () => getDoc(rastroRef()));
await mustFail('tutora grava posição no lugar do prestador', () => setDoc(rastroRef(), rastroOk()));
await logout();
await login(demo('ana'));
await mustFail('outro prestador vê o mapa', () => getDoc(rastroRef()));
await logout();
// Fecha o pedido de teste (check-in, andamento e conclusão com check-out).
await login(demo('joao'));
await checkIn(idRastro);
await ir('em_andamento', undefined, { pedidoId: idRastro });
await ir('concluido', undefined, { pedidoId: idRastro });
await mustFail('GPS depois de concluído', () => setDoc(rastroRef(), rastroOk()));
await logout();

// ---------- Família (co-tutores) ----------
const pedro = await login(demo('pedro'));
await logout();
await login(demo('maria'));
const codigoOk = 'PT' + Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const conviteRef = doc(db, 'convitesFamilia', codigoOk);
const daqui = (h) => Timestamp.fromMillis(Date.now() + h * 3_600_000);
await mustFail('convite com código fora do formato', () =>
  setDoc(doc(db, 'convitesFamilia', 'abc123'), { donoId: maria, donoNome: 'Maria', criadoEm: serverTimestamp(), expiraEm: daqui(24) }),
);
await mustFail('convite que vale mais de 48 h', () =>
  setDoc(doc(db, 'convitesFamilia', 'PTSTZZ'), { donoId: maria, donoNome: 'Maria', criadoEm: serverTimestamp(), expiraEm: daqui(72) }),
);
await mustFail('convite em nome de outro tutor', () =>
  setDoc(doc(db, 'convitesFamilia', 'PTSTYY'), { donoId: pedro, donoNome: 'Pedro', criadoEm: serverTimestamp(), expiraEm: daqui(24) }),
);
await mustPass('tutora cria convite de família', () => setDoc(conviteRef, { donoId: maria, donoNome: 'Maria', criadoEm: serverTimestamp(), expiraEm: daqui(48) }));
await logout();

await login(demo('pedro'));
const membroRef = doc(db, 'familias', maria, 'membros', pedro);
const membro = (codigo = codigoOk) => ({ nome: 'Pedro Souza', foto: null, codigo, entrouEm: serverTimestamp() });
await mustFail('fora da família: lê os pets da tutora', () => getDocs(query(collection(db, 'pets'), where('donoId', '==', maria))));
await mustFail('fora da família: lê os pedidos da tutora', () => getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', maria))));
await mustFail('entra com código que não existe', () => setDoc(membroRef, membro('PTSTXX')));
await mustFail('entra na família de outro com o código da tutora', () => setDoc(doc(db, 'familias', joao, 'membros', pedro), membro()));
await mustFail('entra com campo extra', () => setDoc(membroRef, { ...membro(), admin: true }));
await mustPass('familiar entra com o código', () => setDoc(membroRef, membro()));
await mustPass('co-tutor lê os pets da tutora', () => getDocs(query(collection(db, 'pets'), where('donoId', '==', maria))));
const pedidosFamilia = await getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', maria)));
await mustPass('co-tutor lê os pedidos da tutora', async () => {
  if (!pedidosFamilia.size) throw new Error('sem pedidos da tutora');
});
const umPedido = pedidosFamilia.docs[0];
await mustPass('co-tutor lê diário, fotos e check-in de um pedido', async () => {
  await getDocs(collection(db, 'pedidos', umPedido.id, 'diario'));
  await getDocs(collection(db, 'pedidos', umPedido.id, 'fotos'));
  await getDocs(collection(db, 'pedidos', umPedido.id, 'presenca'));
});
await mustFail('co-tutor lê o endereço privado do pedido', () => getDoc(doc(db, 'pedidoPrivado', umPedido.id)));
await mustFail('co-tutor edita o pet da tutora', () => updateDoc(doc(db, 'pets', pet.id), { nome: 'Outro' }));
await mustFail('co-tutor cancela pedido da tutora', () =>
  updateDoc(umPedido.ref, { status: 'cancelado', [`tempos.cancelado`]: serverTimestamp() }),
);
await mustFail('co-tutor lê os pedidos de outro tutor', () => getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', joao))));
const tokensMaria = doc(db, 'pushTokens', maria);
await mustPass('co-tutor põe o aparelho nos avisos da tutora', () =>
  setDoc(tokensMaria, { familia: { [pedro]: ['ExponentPushToken[teste-pedro]'] } }, { merge: true }),
);
await mustFail('co-tutor mexe na lista de outro familiar', () => setDoc(tokensMaria, { familia: { [joao]: ['x'] } }, { merge: true }));
await mustFail('co-tutor troca os aparelhos da tutora', () => setDoc(tokensMaria, { tokens: ['ExponentPushToken[intruso]'] }, { merge: true }));
await logout();

await login(demo('joao'));
await mustFail('prestador entra como co-tutor', () =>
  setDoc(doc(db, 'familias', maria, 'membros', joao), { nome: 'João', foto: null, codigo: codigoOk, entrouEm: serverTimestamp() }),
);
await mustFail('prestador lista os familiares da tutora', () => getDocs(collection(db, 'familias', maria, 'membros')));
await logout();

await login(demo('maria'));
await mustPass('tutora atualiza os próprios aparelhos com familiares na lista', () =>
  setDoc(doc(db, 'pushTokens', maria), { tokens: arrayUnion('ExponentPushToken[teste-maria]') }, { merge: true }),
);
await mustPass('tutora vê os familiares', () => getDocs(collection(db, 'familias', maria, 'membros')));
await mustPass('tutora tira o familiar (aparelhos e participação)', async () => {
  await updateDoc(doc(db, 'pushTokens', maria), { [`familia.${pedro}`]: deleteField() });
  await deleteDoc(doc(db, 'familias', maria, 'membros', pedro));
});
await mustPass('tutora apaga o convite', () => deleteDoc(conviteRef));
await updateDoc(doc(db, 'pushTokens', maria), { tokens: arrayRemove('ExponentPushToken[teste-maria]') }).catch(() => {});
await logout();

await login(demo('pedro'));
await mustFail('ex-co-tutor lê os pets da tutora', () => getDocs(query(collection(db, 'pets'), where('donoId', '==', maria))));
await logout();

// ---------- Indique e ganhe ----------
await login(demo('maria'));
const codigoMaria = 'MT' + Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
await mustFail('código de indicação em nome de outro', () => setDoc(doc(db, 'codigosIndicacao', 'MTZZZ2'), { uid: joao, nome: 'João', papel: 'prestador' }));
await mustFail('código com papel trocado', () => setDoc(doc(db, 'codigosIndicacao', 'MTZZZ3'), { uid: maria, nome: 'Maria', papel: 'prestador' }));
await mustPass('tutora cria o próprio código', () => setDoc(doc(db, 'codigosIndicacao', codigoMaria), { uid: maria, nome: 'Maria Souza', papel: 'tutor' }));
await mustFail('conta antiga usa código (passou do prazo)', () =>
  setDoc(doc(db, 'indicacoes', maria), {
    indicadorId: joao, indicadorNome: 'João', indicadorPapel: 'prestador', indicadoNome: 'Maria', indicadoPapel: 'tutor',
    codigo: codigoMaria, valida: false, resgatada: false, criadoEm: serverTimestamp(),
  }),
);
await logout();

// Conta nova: o perfil é recriado a cada rodada (criadoEm do servidor dentro dos 7 dias).
const indicado = (await sessao(demo('indicado'), { nome: 'Novo Indicado' })).uid;
await login(demo('indicado'));
await deleteDoc(doc(db, 'indicacoes', indicado)).catch(() => {});
await deleteDoc(doc(db, 'users', indicado)).catch(() => {});
await mustFail('perfil novo com data de cadastro inventada', () =>
  setDoc(doc(db, 'users', indicado), { papel: 'tutor', nome: 'Novo Indicado', onboarded: false, verificado: false, avaliacao: 0, avaliacoes: 0, criadoEm: Timestamp.now() }),
);
await mustPass('conta nova cria o perfil', () =>
  setDoc(doc(db, 'users', indicado), { papel: 'tutor', nome: 'Novo Indicado', onboarded: false, verificado: false, avaliacao: 0, avaliacoes: 0, criadoEm: serverTimestamp() }),
);
const indicacaoRef = doc(db, 'indicacoes', indicado);
const indicacao = (extra = {}) => ({
  indicadorId: maria, indicadorNome: 'Maria Souza', indicadorPapel: 'tutor', indicadoNome: 'Novo Indicado', indicadoPapel: 'tutor',
  codigo: codigoMaria, valida: false, resgatada: false, criadoEm: serverTimestamp(), ...extra,
});
await mustFail('indicação já nasce válida', () => setDoc(indicacaoRef, indicacao({ valida: true })));
await mustFail('indicação com indicador que não é o dono do código', () => setDoc(indicacaoRef, indicacao({ indicadorId: joao })));
await mustFail('indicação de outra pessoa', () => setDoc(doc(db, 'indicacoes', joao), indicacao()));
await mustPass('conta nova usa o código da tutora', () => setDoc(indicacaoRef, indicacao()));
await mustFail('indicado valida sem ter concluído serviço', async () => {
  const outro = await getDocs(query(collection(db, 'pedidos'), where('tutorId', '==', indicado), limit(1)));
  return updateDoc(indicacaoRef, { valida: true, pedidoValidante: outro.docs[0]?.id ?? 'nenhum' });
});
await mustPass('indicado lê os aparelhos de quem o indicou (aviso)', () => getDoc(doc(db, 'pushTokens', maria)));
await logout();

await login(demo('maria'));
await mustPass('indicadora vê quem indicou', () => getDocs(query(collection(db, 'indicacoes'), where('indicadorId', '==', maria))));
await mustFail('indicadora valida a indicação por conta própria', () => updateDoc(doc(db, 'indicacoes', indicado), { valida: true }));
await mustFail('indicadora marca resgatada sem resgate no perfil', () => updateDoc(doc(db, 'indicacoes', indicado), { resgatada: true }));
await logout();

await login(demo('joao'));
await mustFail('outro usuário lê a indicação', () => getDoc(doc(db, 'indicacoes', indicado)));
await mustFail('prestador se dá destaque', () => updateDoc(doc(db, 'users', joao), { destaqueAte: Timestamp.fromMillis(Date.now() + 86_400_000) }));
await mustFail('prestador resgata destaque com indicações que não são dele', () =>
  updateDoc(doc(db, 'users', joao), { destaqueAte: Timestamp.fromMillis(Date.now() + 86_400_000), indicacaoResgate: `${indicado}|a|b` }),
);
await logout();

await login(demo('indicado'));
await mustPass('indicado apaga a própria indicação (exclusão de conta)', () => deleteDoc(indicacaoRef));
await logout();
await login(demo('maria'));
await mustPass('tutora apaga o próprio código', () => deleteDoc(doc(db, 'codigosIndicacao', codigoMaria)));
await logout();

// ---------- Respostas rápidas ----------
await login(demo('joao'));
await mustPass('prestador salva as próprias respostas rápidas', () =>
  setDoc(doc(db, 'respostasRapidas', joao), { itens: ['Olá, {nome}!', 'Cheguei!'], atualizadoEm: serverTimestamp() }),
);
await mustFail('respostas rápidas acima do limite', () =>
  setDoc(doc(db, 'respostasRapidas', joao), { itens: Array.from({ length: 13 }, (_, i) => `r${i}`), atualizadoEm: serverTimestamp() }),
);
await mustFail('respostas rápidas com campo extra', () =>
  setDoc(doc(db, 'respostasRapidas', joao), { itens: [], atualizadoEm: serverTimestamp(), admin: true }),
);
await mustFail('prestador escreve as respostas de outro', () =>
  setDoc(doc(db, 'respostasRapidas', maria), { itens: ['x'], atualizadoEm: serverTimestamp() }),
);
await mustPass('prestador apaga as próprias respostas', () => deleteDoc(doc(db, 'respostasRapidas', joao)));
await logout();
await login(demo('maria'));
await mustFail('tutora lê as respostas do prestador', () => getDoc(doc(db, 'respostasRapidas', joao)));
await logout();

// ---------- Quem viu a ficha do pet ----------
const hojeAcesso = (() => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
})();
await login(demo('maria'));
for (const d of (await getDocs(collection(db, 'acessosPet', maria, 'registros'))).docs) await deleteDoc(d.ref);
await logout();
await login(demo('joao'));
const pedidoAcesso = (await getDocs(query(collection(db, 'pedidos'), where('prestadorId', '==', joao), where('tutorId', '==', maria), limit(1)))).docs[0];
const nomeJoao = (await getDoc(doc(db, 'users', joao))).data().nome;
const acesso = (extra = {}) => ({
  quemId: joao, quemNome: nomeJoao, papel: 'prestador', pedidoId: pedidoAcesso.id, petId: pedidoAcesso.data().petId,
  petNome: pedidoAcesso.data().pet.nome, dia: hojeAcesso, em: serverTimestamp(), ...extra,
});
const acessoRef = doc(db, 'acessosPet', maria, 'registros', `${joao}_${pedidoAcesso.id}_${hojeAcesso}`);
await mustFail('prestador registra acesso com nome de outro', () => setDoc(acessoRef, acesso({ quemNome: 'Fulano' })));
await mustFail('prestador registra acesso a pet que não é do pedido', () => setDoc(acessoRef, acesso({ petId: 'outro-pet' })));
await mustFail('prestador registra acesso com id fora do padrão', () => setDoc(doc(db, 'acessosPet', maria, 'registros', 'qualquer'), acesso()));
await mustFail('prestador registra acesso no tutor errado', () =>
  setDoc(doc(db, 'acessosPet', ana, 'registros', `${joao}_${pedidoAcesso.id}_${hojeAcesso}`), acesso()),
);
await mustPass('prestador registra que viu a ficha', () => setDoc(acessoRef, acesso()));
await mustFail('prestador reescreve o registro', () => setDoc(acessoRef, acesso()));
await mustFail('prestador lê o registro de acessos', () => getDocs(collection(db, 'acessosPet', maria, 'registros')));
await logout();
await login(demo('pedro'));
await mustFail('fora da família registra acesso de co-tutor', () =>
  setDoc(doc(db, 'acessosPet', maria, 'registros', `${pedro}_familia-${pet.id}_${hojeAcesso}`), {
    quemId: pedro, quemNome: 'Pedro Souza', papel: 'familia', pedidoId: null, petId: pet.id, petNome: pet.nome, dia: hojeAcesso, em: serverTimestamp(),
  }),
);
await logout();
await login(demo('maria'));
await mustPass('tutora vê quem viu a ficha', () => getDocs(collection(db, 'acessosPet', maria, 'registros')));
await mustPass('tutora apaga o registro (exclusão de conta)', () => deleteDoc(doc(db, 'acessosPet', maria, 'registros', acessoRef.id)));
await logout();

// ---------- Pix manual, comprovante, gorjeta, chave do prestador, saúde do pet ----------
await login(demo('maria'));
let idPix;
await mustPass('tutor cria pedido (Pix)', async () => {
  idPix = await criar();
});
await logout();

await login(demo('joao'));
await mustPass('prestador aceita (Pix)', () => ir('aceito', undefined, { pedidoId: idPix }));
await mustPass('prestador cadastra a chave Pix', () =>
  setDoc(doc(db, 'recebedores', joao), { tipoChave: 'email', chavePix: 'joao@demo.petapp.example', titular: 'João Demo', atualizadoEm: serverTimestamp() }, { merge: true }),
);
await mustFail('prestador inventa recebedor do Pagar.me', () => setDoc(doc(db, 'recebedores', joao), { recipientId: 'rp_falso' }, { merge: true }));
await mustFail('chave Pix com tipo inválido', () =>
  setDoc(doc(db, 'recebedores', joao), { tipoChave: 'boleto', chavePix: '12345', titular: 'João', atualizadoEm: serverTimestamp() }, { merge: true }),
);
await mustFail('prestador lê a comparação facial', () => getDoc(doc(db, 'verificacaoRosto', joao)));
await mustFail('prestador marca o próprio pedido como pago', () => updateDoc(doc(db, 'pedidos', idPix), { pagamento: 'pago' }));
await logout();

await login(demo('maria'));
const valorPix = prestJoao.precos.passeio60;
const taxaPix = Math.round(valorPix * 0.05);
const comissaoPix = Math.round(valorPix * 0.08);
const pagBase = (extra = {}) => ({
  tutorId: maria,
  prestadorId: joao,
  tutorNome: tutor.nome,
  prestadorNome: prestJoao.nome,
  descricao: 'passeio · teste',
  modo: 'manual',
  status: 'informado',
  valor: valorPix,
  taxaTutor: taxaPix,
  centavos: 37,
  totalTutor: valorPix + taxaPix + 37,
  comissao: comissaoPix,
  repasse: valorPix - comissaoPix,
  txid: `PC${idPix}`.slice(0, 25),
  informadoEm: serverTimestamp(),
  ...extra,
});
await mustFail('tutor avisa Pix com valor menor', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ valor: 100, totalTutor: 100 + taxaPix + 37, repasse: 100 - comissaoPix })));
await mustFail('tutor avisa Pix sem taxa e sem cupom', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ taxaTutor: 0, totalTutor: valorPix + 37 })));
await mustFail('tutor avisa já como pago', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ status: 'pago' })));
await mustFail('tutor avisa com total que não fecha', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ totalTutor: valorPix })));
await mustFail('tutor avisa sem centavos de identificação', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ centavos: 0, totalTutor: valorPix + taxaPix })));
await mustFail('centavos de identificação acima de 99', () => setDoc(doc(db, 'pagamentos', idPix), pagBase({ centavos: 150, totalTutor: valorPix + taxaPix + 150 })));
await mustPass('tutor avisa o Pix', () => setDoc(doc(db, 'pagamentos', idPix), pagBase()));
await mustFail('tutor confirma o próprio Pix', () => updateDoc(doc(db, 'pagamentos', idPix), { status: 'pago' }));
await mustFail('tutor manda gorjeta antes do serviço', () =>
  updateDoc(doc(db, 'pagamentos', idPix), { gorjeta: 1000, gorjetaStatus: 'informada', gorjetaEm: serverTimestamp() }),
);
await mustPass('tutor anexa comprovante', () =>
  setDoc(doc(db, 'comprovantesPix', idPix), { tutorId: maria, imagem: 'data:image/jpeg;base64,AAAA', criadoEm: serverTimestamp() }),
);
await mustFail('comprovante grande demais', () =>
  setDoc(doc(db, 'comprovantesPix', idPix), { tutorId: maria, imagem: 'x'.repeat(600001), criadoEm: serverTimestamp() }),
);
const lembrete = (extra = {}) => ({
  donoId: maria,
  petId: pet.id,
  petNome: pet.nome,
  tipo: 'vacina',
  titulo: 'V10',
  proxima: Timestamp.fromMillis(Date.now() + 86_400_000),
  repetirDias: 365,
  criadoEm: serverTimestamp(),
  ...extra,
});
await mustPass('tutora cria e apaga lembrete de saúde', async () => {
  const r = await addDoc(collection(db, 'lembretesSaude'), lembrete());
  await deleteDoc(r);
});
await mustFail('lembrete com tipo inválido', () => addDoc(collection(db, 'lembretesSaude'), lembrete({ tipo: 'cirurgia' })));
await logout();

const anaUid = await login(demo('ana'));
await mustFail('outro prestador lê o Pix', () => getDoc(doc(db, 'pagamentos', idPix)));
await mustFail('outro prestador lê o comprovante', () => getDoc(doc(db, 'comprovantesPix', idPix)));
await mustFail('prestador cria lembrete no pet alheio', () => addDoc(collection(db, 'lembretesSaude'), lembrete({ donoId: anaUid })));
await mustFail('prestador lê a chave Pix de outro', () => getDoc(doc(db, 'recebedores', joao)));
await logout();

await login(demo('joao'));
await mustPass('prestador lê o Pix do próprio pedido', () => getDoc(doc(db, 'pagamentos', idPix)));
await logout();

const adminUid = await login(demo('admin'));
if ((await getDoc(doc(db, 'admins', adminUid)).catch(() => null))?.exists()) {
  await mustPass('admin vê o comprovante', () => getDoc(doc(db, 'comprovantesPix', idPix)));
  await mustPass('admin confirma o Pix (libera o serviço)', async () => {
    const b = writeBatch(db);
    b.update(doc(db, 'pagamentos', idPix), { status: 'pago', confirmadoEm: serverTimestamp(), motivo: '' });
    b.update(doc(db, 'pedidos', idPix), { pagamento: 'pago' });
    await b.commit();
  });
  await mustFail('admin muda o valor do pagamento', () => updateDoc(doc(db, 'pagamentos', idPix), { totalTutor: 1 }));
  await mustFail('admin mexe em outro campo do pedido', () => updateDoc(doc(db, 'pedidos', idPix), { valor: 1 }));
  await logout();
  await login(demo('joao'));
  await mustPass('prestador lê o endereço depois do pagamento', () => getDoc(doc(db, 'pedidoPrivado', idPix)));
} else {
  console.log('(sem admins/{uid} da conta admin demo: testes de admin do Pix pulados)');
}
await logout();

// Limpeza: a tutora cancela o pedido de teste (aceito, longe no futuro).
await login(demo('maria'));
await deleteDoc(doc(db, 'comprovantesPix', idPix)).catch(() => {});
await ir('cancelado', undefined, { pedidoId: idPix }).catch(() => {});
await logout();

// ---------- Pacotes de passeio ----------
const unitPk = prestJoao.precos.passeio60;
const contaPk = (qtd, pct) => {
  const descontoValor = Math.round(unitPk * qtd * pct);
  const valor = unitPk * qtd - descontoValor;
  const taxaTutor = Math.round(valor * 0.05);
  const comissao = Math.round(valor * 0.08);
  return { valorUnit: unitPk, desconto: pct, descontoValor, valor, taxaTutor, centavos: 12, totalTutor: valor + taxaTutor + 12, comissao, repasse: valor - comissao };
};
await login(demo('maria'));
const pkRef = doc(collection(db, 'pacotes'));
const pkBase = (extra = {}) => ({
  tutorId: maria,
  tutorNome: tutor.nome,
  prestadorId: joao,
  prestadorNome: prestJoao.nome,
  tipo: 'passeio',
  duracaoMin: 60,
  quantidade: 8,
  usados: 0,
  ...contaPk(8, 0.1),
  status: 'informado',
  txid: `PK${pkRef.id}`.slice(0, 25),
  informadoEm: serverTimestamp(),
  ...extra,
});
await mustFail('pacote com desconto maior que a tabela', () => setDoc(pkRef, pkBase(contaPk(8, 0.3))));
await mustFail('pacote com preço unitário menor', () => setDoc(pkRef, pkBase({ valorUnit: 100 })));
await mustFail('pacote já com créditos usados', () => setDoc(pkRef, pkBase({ usados: 2 })));
await mustFail('pacote já marcado como pago', () => setDoc(pkRef, pkBase({ status: 'pago' })));
await mustPass('tutora compra pacote de 8 passeios', () => setDoc(pkRef, pkBase()));
await mustFail('tutora libera o próprio pacote', () => updateDoc(pkRef, { status: 'pago' }));
let idPk;
await mustPass('tutor cria passeio (pacote)', async () => {
  idPk = await criar();
});
await logout();
await login(demo('ana'));
await mustFail('outro prestador lê o pacote', () => getDoc(pkRef));
await logout();
await login(demo('joao'));
await mustPass('prestador lê o pacote comprado com ele', () => getDoc(pkRef));
await mustPass('prestador aceita (pacote)', () => ir('aceito', undefined, { pedidoId: idPk }));
await logout();

const usar = () => {
  const b = writeBatch(db);
  const repasse = Math.round(contaPk(8, 0.1).repasse / 8);
  b.set(doc(db, 'pagamentos', idPk), {
    tutorId: maria, prestadorId: joao, tutorNome: tutor.nome, prestadorNome: prestJoao.nome, descricao: 'passeio (pacote)',
    modo: 'manual', status: 'pago', pacoteId: pkRef.id, valor: unitPk, taxaTutor: 0, totalTutor: 0, comissao: 0, repasse,
    txid: `PC${idPk}`.slice(0, 25), informadoEm: serverTimestamp(), confirmadoEm: serverTimestamp(),
  });
  b.update(pkRef, { usados: increment(1), ultimoPedido: idPk });
  b.update(doc(db, 'pedidos', idPk), { pagamento: 'pago' });
  return b.commit();
};
await login(demo('maria'));
await mustFail('tutora usa pacote ainda não confirmado', usar);
await logout();

const adminPk = await login(demo('admin'));
if ((await getDoc(doc(db, 'admins', adminPk)).catch(() => null))?.exists()) {
  await mustFail('admin dá validade de 1 ano', () => updateDoc(pkRef, { status: 'pago', confirmadoEm: serverTimestamp(), validoAte: Timestamp.fromMillis(Date.now() + 365 * 86_400_000) }));
  await mustPass('admin confirma o pacote', () => updateDoc(pkRef, { status: 'pago', confirmadoEm: serverTimestamp(), validoAte: Timestamp.fromMillis(Date.now() + 90 * 86_400_000) }));
  await logout();
  await login(demo('maria'));
  await mustFail('tutora usa crédito sem criar o pagamento', () => updateDoc(pkRef, { usados: increment(1), ultimoPedido: idPk }));
  await mustPass('tutora paga o passeio com o pacote', usar);
  await mustFail('tutora usa o pacote duas vezes no mesmo pedido', usar);
  await logout();
  await login(demo('joao'));
  await mustPass('prestador lê o endereço (pago com pacote)', () => getDoc(doc(db, 'pedidoPrivado', idPk)));
} else {
  console.log('(sem admins/{uid} da conta admin demo: testes de uso do pacote pulados)');
}
await logout();
await login(demo('maria'));
await ir('cancelado', undefined, { pedidoId: idPk }).catch(() => {});
await logout();

// ---------- Termos e exclusão de conta ----------
const negado = (msg) => Object.assign(new Error(msg), { code: 'permission-denied' });
await login(demo('maria'));
await mustPass('tutora aceita os termos', () => setDoc(doc(db, 'consents', maria), { versao: '2026-10-08', aceitoEm: serverTimestamp() }));
await mustFail('aceite com data inventada', () => setDoc(doc(db, 'consents', maria), { versao: '2026-10-08', aceitoEm: Timestamp.now() }));
await mustFail('aceite com campo extra', () => setDoc(doc(db, 'consents', maria), { versao: '2026-10-08', aceitoEm: serverTimestamp(), admin: true }));
await mustFail('tutora lê aceite de outro', () => getDoc(doc(db, 'consents', joao)));
await mustFail('tutora apaga perfil de outro', () => deleteDoc(doc(db, 'users', joao)));
await mustFail('tutora apaga contato de outro', () => deleteDoc(doc(db, 'contacts', joao)));
await mustFail('tutora apaga favoritos de outro', () => deleteDoc(doc(db, 'favoritos', ana)));
await mustFail('tutora apaga documento de verificação de outro', () => deleteDoc(doc(db, 'verificacaoDocs', joao + '_identidade')));
await mustFail('tutora apaga imagem de verificação de outro', () => deleteDoc(doc(db, 'verificacaoImagens', joao + '_identidade')));
await mustPass('tutora lista os próprios endereços de pedidos', () => getDocs(query(collection(db, 'pedidoPrivado'), where('tutorId', '==', maria))));
await mustFail('tutora apaga endereço de pedido em andamento', async () => {
  const privados = await getDocs(query(collection(db, 'pedidoPrivado'), where('tutorId', '==', maria)));
  for (const d of privados.docs) {
    const p = await getDoc(doc(db, 'pedidos', d.id));
    if (!['concluido', 'cancelado', 'recusado', 'expirado'].includes(p.data()?.status)) return deleteDoc(d.ref);
  }
  throw negado('sem pedido ativo para testar');
});
await mustFail('avaliação: troca o nome por outro texto', async () => {
  const r = await getDocs(query(collection(db, 'reviews'), where('tutorId', '==', maria)));
  if (!r.docs.length) throw negado('sem avaliação para testar');
  return updateDoc(r.docs[0].ref, { tutorNome: 'Fulano' });
});
await logout();
await login(demo('joao'));
if ((await getDoc(doc(db, 'users', joao))).data()?.verificado) {
  await mustFail('prestador com selo apaga os próprios documentos', () => deleteDoc(doc(db, 'verificacaoDocs', joao + '_identidade')));
}
await logout();

// ---------- Presença (bolinha verde) ----------
await login(demo('maria'));
await mustPass('tutora marca que está online', () => setDoc(doc(db, 'online', maria), { ativo: true, vistoEm: serverTimestamp() }));
await mustFail('presença com horário inventado', () => setDoc(doc(db, 'online', maria), { ativo: true, vistoEm: Timestamp.now() }));
await mustFail('presença com localização', () => setDoc(doc(db, 'online', maria), { ativo: true, vistoEm: serverTimestamp(), lat: 1 }));
await mustFail('marca outra pessoa online', () => setDoc(doc(db, 'online', joao), { ativo: true, vistoEm: serverTimestamp() }));
await mustPass('vê se o prestador está online', () => getDoc(doc(db, 'online', joao)));
await mustPass('esconde a própria presença', () => deleteDoc(doc(db, 'online', maria)));
await logout();

console.log(falhas ? `\n${falhas} falha(s)` : '\nTodas as regras se comportaram como esperado.');
process.exit(falhas ? 1 : 0);
