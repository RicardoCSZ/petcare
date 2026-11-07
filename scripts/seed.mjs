// Dados demo pelo SDK cliente (passa pelas regras, como o app).
// Idempotente: pode rodar de novo. Uso: npm run seed
//
// Pet shops e selo de verificado exigem admin: crie no console do Firebase o documento
// admins/{uid da conta admin@demo.petapp.example} (qualquer campo) e rode o seed de novo.

import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

import { demo, seedPassword, sessao } from './_firebase.mjs';

seedPassword({ create: true });

/** Cria a conta e o perfil (campos de confiança zerados, como o app faz) e completa o cadastro. */
async function conta(email, papel, nome, dados, contato) {
  const { uid, db } = await sessao(email, { nome });
  const ref = doc(db, 'users', uid);
  if (!(await getDoc(ref)).exists()) {
    await setDoc(ref, { papel, nome, onboarded: false, verificado: false, avaliacao: 0, avaliacoes: 0, criadoEm: serverTimestamp() });
  }
  await setDoc(doc(db, 'contacts', uid), contato);
  await updateDoc(ref, { nome, onboarded: true, ...dados, atualizadoEm: serverTimestamp() });
  return { uid, db };
}

const faixa = (inicio, fim) => ({ inicio, fim });
const agenda = (semana) => ({ semana, bloqueios: [] });

const prestadores = [
  {
    email: demo('joao'),
    nome: 'João Silva',
    // Hospedagem com o tutor levando o pet: o aceite libera este endereço ao tutor.
    endereco: 'Rua dos Pinheiros, 500 - Pinheiros, São Paulo/SP',
    dados: {
      bairro: 'Pinheiros', cidade: 'São Paulo', anosExperiencia: 3,
      bio: 'Passeio com cães de todos os portes. Experiência com cães reativos.',
      servicos: ['passeio', 'transporte', 'petsitter'],
      precos: { passeio30: 2000, passeio60: 3000, transporte: 4000, petsitter: 9000 },
      agenda: agenda({ 0: null, 1: faixa('07:00', '20:00'), 2: faixa('07:00', '20:00'), 3: faixa('07:00', '20:00'), 4: faixa('07:00', '20:00'), 5: faixa('07:00', '20:00'), 6: faixa('08:00', '14:00') }),
    },
  },
  {
    email: demo('ana'),
    nome: 'Ana Costa',
    endereco: 'Rua Harmonia, 200 - Vila Madalena, São Paulo/SP',
    dados: {
      bairro: 'Vila Madalena', cidade: 'São Paulo', anosExperiencia: 2,
      bio: 'Pet sitter de gatos e cães pequenos. Administro medicamentos.',
      servicos: ['passeio', 'petsitter'],
      precos: { passeio30: 2500, passeio60: 3500, petsitter: 8000 },
      agenda: agenda({ 0: faixa('09:00', '17:00'), 1: faixa('08:00', '18:00'), 2: faixa('08:00', '18:00'), 3: null, 4: faixa('08:00', '18:00'), 5: faixa('08:00', '18:00'), 6: faixa('09:00', '17:00') }),
    },
  },
  {
    email: demo('carlos'),
    nome: 'Carlos Lima',
    dados: {
      bairro: 'Butantã', cidade: 'São Paulo', anosExperiencia: 5,
      bio: 'Motorista pet com carro adaptado e caixa de transporte.',
      servicos: ['transporte'],
      precos: { transporte: 4500 },
      agenda: agenda({ 0: null, 1: faixa('09:00', '17:00'), 2: faixa('09:00', '17:00'), 3: faixa('09:00', '17:00'), 4: faixa('09:00', '17:00'), 5: faixa('09:00', '17:00'), 6: null }),
    },
  },
];

/** JPEG 1×1 de demonstração (as regras não inspecionam o conteúdo da imagem). */
const IMAGEM_DEMO =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

/** CPF de teste com dígitos verificadores válidos (não pertence a ninguém conhecido). */
const CPF_DEMO = '52998224725';
/** Carro de demonstração (CRLV): placa fictícia no formato Mercosul. */
const CARRO_DEMO = { modelo: 'Fiat Doblò', cor: 'Prata', ano: 2019, placa: 'PET1A23' };

/** Envia um documento como o app faz (se ainda não existir: aprovados ficam travados). */
async function enviarDoc({ uid, db }, tipo) {
  const id = `${uid}_${tipo}`;
  if ((await getDoc(doc(db, 'verificacaoDocs', id))).exists()) return;
  const nome = (await getDoc(doc(db, 'users', uid))).data().nome;
  const b = writeBatch(db);
  if (tipo === 'crlv') b.update(doc(db, 'users', uid), { transporteOk: false });
  b.set(doc(db, 'verificacaoImagens', id), { uid, imagem: IMAGEM_DEMO });
  b.set(doc(db, 'verificacaoDocs', id), {
    uid, nome, tipo, status: 'pendente', enviadoEm: serverTimestamp(),
    ...(tipo === 'identidade' && { cpf: CPF_DEMO }),
    ...(tipo === 'crlv' && { veiculo: CARRO_DEMO }),
  });
  await b.commit();
}

const ids = {};
for (const p of prestadores) {
  ids[p.email] = (await conta(p.email, 'prestador', p.nome, p.dados, { telefone: '(11) 90000-0000', ...(p.endereco && { endereco: p.endereco }) })).uid;
  console.log('prestador', p.email);
}

// Tutor com um pet
const maria = await conta(demo('maria'), 'tutor', 'Maria Souza', { bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP' }, {
  telefone: '(11) 98888-7777',
  cep: '05422-001',
  rua: 'Rua dos Pinheiros',
  numero: '100',
  complemento: 'ap. 12',
  endereco: 'Rua dos Pinheiros, 100 - ap. 12 - Pinheiros, São Paulo/SP',
});
const jaTemPet = (await getDocs(query(collection(maria.db, 'pets'), where('donoId', '==', maria.uid)))).size > 0;
if (!jaTemPet) {
  await setDoc(doc(maria.db, 'pets', `thor-${maria.uid.slice(0, 6)}`), {
    donoId: maria.uid, nome: 'Thor', especie: 'cachorro', raca: 'Golden Retriever', sexo: 'macho',
    idadeAnos: 4, pesoKg: 32, porte: 'grande', temperamento: 'Dócil', vacinas: ['V10', 'Antirrábica'],
    castrado: true, observacoes: 'Não gosta de outros cães machos.', atualizadoEm: serverTimestamp(),
  });
}
console.log('tutor', demo('maria'));

// Familiar da Maria: entra na família dela com um código (co-tutor, src/lib/familia.ts).
await conta(demo('pedro'), 'tutor', 'Pedro Souza', { bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP' }, { telefone: '(11) 96666-5555' });
console.log('co-tutor', demo('pedro'));

// Dono de pet shop (cadastra a própria loja; os testes das regras usam esta conta)
await conta(demo('loja'), 'petshop', 'Loja Teste', { bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP' }, { telefone: '(11) 97777-6666' });
console.log('pet shop', demo('loja'));

// Admin (o papel de admin vem do documento admins/{uid}, criado no console)
const admin = await conta(demo('admin'), 'tutor', 'Admin PetApp', { bairro: 'Centro', cidade: 'São Paulo' }, { telefone: '', endereco: '' });
if ((await getDoc(doc(admin.db, 'admins', admin.uid))).exists()) {
  await setDoc(doc(admin.db, 'petShops', 'amigo-pet'), {
    nome: 'Pet Shop Amigo Pet', endereco: 'Rua das Flores, 120 — Pinheiros', avaliacao: 4.8,
    bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP', geo: { lat: -23.5629, lng: -46.6919 },
    semana: { 0: null, 1: { inicio: '08:00', fim: '19:00' }, 2: { inicio: '08:00', fim: '19:00' }, 3: { inicio: '08:00', fim: '19:00' },
              4: { inicio: '08:00', fim: '19:00' }, 5: { inicio: '08:00', fim: '19:00' }, 6: { inicio: '08:00', fim: '14:00' } },
    horario: 'Seg a Sex, 08:00–19:00 · Sáb, 08:00–14:00',
    servicos: { banho: 5000, banho_tosa: 8000, unhas: 2000 },
  });
  await setDoc(doc(admin.db, 'petShops', 'vet-patinhas'), {
    nome: 'Vet Center Patinhas', endereco: 'Av. Brasil, 900 — Jardins', avaliacao: 4.6,
    bairro: 'Jardins', cidade: 'São Paulo', uf: 'SP', geo: { lat: -23.5673, lng: -46.6625 },
    semana: { 0: { inicio: '09:00', fim: '13:00' }, 1: { inicio: '09:00', fim: '18:00' }, 2: { inicio: '09:00', fim: '18:00' },
              3: { inicio: '09:00', fim: '18:00' }, 4: { inicio: '09:00', fim: '18:00' }, 5: { inicio: '09:00', fim: '18:00' }, 6: null },
    horario: 'Seg a Sex, 09:00–18:00 · Dom, 09:00–13:00',
    servicos: { veterinario: 15000, higiene: 6000, banho: 5500 },
  });
  console.log('pet shops criados');

  // Verificação pelo fluxo real: prestador envia, admin aprova, selo só com os obrigatórios aprovados.
  const verificar = [
    [demo('joao'), ['identidade', 'selfie', 'residencia', 'antecedentes', 'cnh', 'crlv']],
    [demo('ana'), ['identidade', 'selfie', 'residencia', 'antecedentes']],
  ];
  for (const [email, tipos] of verificar) {
    const p = await sessao(email);
    for (const tipo of tipos) await enviarDoc(p, tipo);
    for (const tipo of tipos) {
      const ref = doc(admin.db, 'verificacaoDocs', `${p.uid}_${tipo}`);
      if ((await getDoc(ref)).data().status === 'pendente') {
        await updateDoc(ref, { status: 'aprovado', motivo: '', analisadoEm: serverTimestamp() });
      }
    }
    await updateDoc(doc(admin.db, 'users', p.uid), { verificado: true });
    // CNH + CRLV aprovados: libera o transporte com o carro do CRLV (sem a placa).
    if (tipos.includes('crlv')) {
      const { modelo, cor, ano } = CARRO_DEMO;
      await updateDoc(doc(admin.db, 'users', p.uid), { transporteOk: true, veiculo: { modelo, cor, ano } });
    }
  }
  // Carlos fica com a identidade na fila do admin.
  await enviarDoc(await sessao(demo('carlos')), 'identidade');
  console.log('João e Ana verificados; identidade do Carlos na fila');
} else {
  console.log(`\n⚠️  Para criar pet shops e verificar prestadores: no console do Firebase, crie o documento
   admins/${admin.uid}  (coleção "admins", ID acima, qualquer campo) e rode "npm run seed" de novo.`);
}

console.log(`\nPronto. Contas (senha = SEED_PASSWORD no .env.local):
  tutor:      ${demo('maria')} (co-tutor dela: ${demo('pedro')})
  prestador:  ${demo('joao')}, ${demo('ana')}, ${demo('carlos')}
  admin:      ${demo('admin')}`);
process.exit(0);
