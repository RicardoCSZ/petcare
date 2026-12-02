import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';

import { avisarDocumento } from './avisos';
import { db, erroListener } from './firebase';
import type { Perfil, Veiculo } from './types';

/**
 * Documentos de verificação do prestador.
 * - verificacaoDocs/{uid}_{tipo}: status (dono e admins leem). O de identidade guarda também o CPF.
 * - verificacaoImagens/{uid}_{tipo}: a foto em JPEG data URI, separada para a fila do admin
 *   listar sem baixar todas as imagens (sem Storage no plano Spark).
 * O selo `verificado` só é aceito pelas regras com os obrigatórios aprovados.
 * Transporte (`transporteOk`) exige também CNH e CRLV aprovados; o CRLV guarda o carro (com placa).
 */

export type TipoDoc = 'identidade' | 'selfie' | 'antecedentes' | 'residencia' | 'cnh' | 'crlv';
export type StatusDoc = 'pendente' | 'aprovado' | 'recusado';

export interface DefDoc {
  tipo: TipoDoc;
  titulo: string;
  desc: string;
  /** Nome de ícone Ionicons. */
  icone: string;
}

export const TIPOS_DOC: DefDoc[] = [
  { tipo: 'identidade', titulo: 'Documento com foto', desc: 'RG ou CNH (frente), legível', icone: 'card-outline' },
  { tipo: 'selfie', titulo: 'Selfie com o documento', desc: 'Seu rosto e o documento na mesma foto', icone: 'person-circle-outline' },
  { tipo: 'residencia', titulo: 'Comprovante de residência', desc: 'Conta de luz, água ou internet dos últimos 3 meses', icone: 'home-outline' },
  { tipo: 'antecedentes', titulo: 'Antecedentes criminais', desc: 'Certidão emitida nos últimos 90 dias', icone: 'document-text-outline' },
  { tipo: 'cnh', titulo: 'CNH válida', desc: 'Obrigatória para transporte de pets', icone: 'car-outline' },
  { tipo: 'crlv', titulo: 'Documento do carro (CRLV)', desc: 'CRLV em dia do carro usado no transporte', icone: 'car-sport-outline' },
];

/** Para receber pedidos de transporte (espelho de transporteDocsOk em firestore.rules). */
export const DOCS_TRANSPORTE: TipoDoc[] = ['cnh', 'crlv'];

/** Obrigatórios para o selo. Espelhado em firestore.rules (função docsOk) — mantenha iguais. */
export function docsObrigatorios(perfil: Pick<Perfil, 'servicos'>): TipoDoc[] {
  const base: TipoDoc[] = ['identidade', 'selfie', 'residencia', 'antecedentes'];
  return perfil.servicos?.includes('transporte') ? [...base, 'cnh'] : base;
}

export const STATUS_DOC: Record<StatusDoc, { rotulo: string; cor: string }> = {
  pendente: { rotulo: 'Em análise', cor: '#D97B2B' },
  aprovado: { rotulo: 'Aprovado', cor: '#27AE60' },
  recusado: { rotulo: 'Recusado', cor: '#EB5757' },
};

export const tituloDoc = (t: TipoDoc) => TIPOS_DOC.find((d) => d.tipo === t)?.titulo ?? t;

export interface DocVerificacao {
  id: string;
  uid: string;
  nome: string;
  tipo: TipoDoc;
  status: StatusDoc;
  cpf?: string;
  /** Só no CRLV. */
  veiculo?: Veiculo;
  motivo?: string;
  enviadoEm?: Timestamp;
  analisadoEm?: Timestamp;
}

/** Legível o bastante para ler uma certidão, pequeno o bastante para um documento do Firestore. */
export const IMAGEM_DOC = { largura: 1400, qualidade: 0.6 };
export const MAX_IMAGEM = 900_000;

const idDoc = (uid: string, tipo: TipoDoc) => `${uid}_${tipo}`;

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23), sem traço. Espelho de firestore.rules. */
export const normalizarPlaca = (p: string) => p.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const placaValida = (p: string) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizarPlaca(p));
export const formatarPlaca = (p: string) => {
  const n = normalizarPlaca(p);
  // Antiga com traço (ABC-1234); Mercosul sem (ABC1D23).
  return /^[A-Z]{3}[0-9]{4}$/.test(n) ? `${n.slice(0, 3)}-${n.slice(3)}` : n;
};
export const ANO_MIN_VEICULO = 1980;
export const textoVeiculo = (v: { modelo: string; cor: string; ano?: number }) => `${v.modelo} ${v.cor.toLowerCase()}${v.ano ? ` · ${v.ano}` : ''}`;

/** Valida CPF (dígitos verificadores). Aceita com ou sem pontuação. */
export function cpfValido(cpf: string) {
  const d = cpf.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function formatarCpf(cpf: string) {
  const d = cpf.replace(/\D/g, '').slice(0, 11);
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function watchMeusDocs(uid: string, cb: (docs: DocVerificacao[]) => void) {
  const q = query(collection(db, 'verificacaoDocs'), where('uid', '==', uid));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DocVerificacao)), erroListener);
}

export async function enviarDoc(uid: string, nome: string, tipo: TipoDoc, imagem: string, cpf?: string, veiculo?: Veiculo) {
  if (imagem.length > MAX_IMAGEM) throw new Error('muito-grande');
  const id = idDoc(uid, tipo);
  const batch = writeBatch(db);
  // CRLV novo (ex.: trocou de carro): transporte pausa até a nova análise (as regras exigem).
  if (tipo === 'crlv') batch.update(doc(db, 'users', uid), { transporteOk: false });
  batch.set(doc(db, 'verificacaoImagens', id), { uid, imagem });
  batch.set(doc(db, 'verificacaoDocs', id), {
    uid,
    nome,
    tipo,
    status: 'pendente',
    enviadoEm: serverTimestamp(),
    ...(tipo === 'identidade' && { cpf: (cpf ?? '').replace(/\D/g, '') }),
    ...(tipo === 'crlv' && veiculo && {
      veiculo: { modelo: veiculo.modelo.trim(), cor: veiculo.cor.trim(), ano: veiculo.ano, placa: normalizarPlaca(veiculo.placa) },
    }),
  });
  await batch.commit();
}

/** Carro do CRLV aprovado do próprio prestador (vai no pedido de transporte ao aceitar). */
export async function meuVeiculo(uid: string): Promise<Veiculo | null> {
  const d = (await getDoc(doc(db, 'verificacaoDocs', idDoc(uid, 'crlv')))).data() as DocVerificacao | undefined;
  return d?.status === 'aprovado' && d.veiculo ? d.veiculo : null;
}

export async function getImagemDoc(id: string) {
  const snap = await getDoc(doc(db, 'verificacaoImagens', id));
  return (snap.data()?.imagem as string | undefined) ?? null;
}

// ---------- Admin ----------

/** Resultado da comparação facial selfie × documento (gravado pela Cloud Function). */
export type SituacaoRosto = 'confere' | 'duvidoso' | 'nao_confere' | 'sem_rosto' | 'erro';
export interface ResultadoRosto {
  situacao: SituacaoRosto;
  similaridade?: number | null;
  rostosNaSelfie?: number | null;
  provedor?: string;
  erro?: string;
  comparadoEm?: Timestamp;
}

export const SITUACAO_ROSTO: Record<SituacaoRosto, { rotulo: string; cor: string }> = {
  confere: { rotulo: 'Rosto confere com o documento', cor: '#27AE60' },
  duvidoso: { rotulo: 'Rosto parecido, confira com atenção', cor: '#D97B2B' },
  nao_confere: { rotulo: 'Rosto NÃO confere com o documento', cor: '#EB5757' },
  sem_rosto: { rotulo: 'Rosto não encontrado em uma das fotos', cor: '#EB5757' },
  erro: { rotulo: 'Comparação indisponível no momento', cor: '#828282' },
};

/** Só admins (regras). null = ainda não comparado (falta selfie/documento ou servidor desligado). */
export function watchRosto(uid: string, cb: (r: ResultadoRosto | null) => void) {
  return onSnapshot(
    doc(db, 'verificacaoRosto', uid),
    (snap) => cb(snap.exists() ? (snap.data() as ResultadoRosto) : null),
    () => cb(null),
  );
}

export function watchDocsPendentes(cb: (docs: DocVerificacao[]) => void) {
  const q = query(collection(db, 'verificacaoDocs'), where('status', '==', 'pendente'));
  return onSnapshot(q, (snap) =>
    cb(
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as DocVerificacao)
        .sort((a, b) => (a.enviadoEm?.toMillis() ?? 0) - (b.enviadoEm?.toMillis() ?? 0)),
    ),
    erroListener,
  );
}

/**
 * Aprova/recusa um documento e recalcula o selo do prestador.
 * Devolve o novo valor de `verificado`.
 */
export async function analisarDoc(d: DocVerificacao, aprovar: boolean, motivo = '') {
  await updateDoc(doc(db, 'verificacaoDocs', d.id), {
    status: aprovar ? 'aprovado' : 'recusado',
    motivo: aprovar ? '' : motivo.trim(),
    analisadoEm: serverTimestamp(),
  });
  const antes = (await getDoc(doc(db, 'users', d.uid))).data()?.verificado === true;
  const verificado = await recalcularSelo(d.uid);
  void avisarDocumento(d.uid, tituloDoc(d.tipo), aprovar, motivo.trim(), verificado && !antes);
  return verificado;
}

/**
 * Selo = todos os obrigatórios aprovados; transporte = CNH e CRLV aprovados, com o carro do CRLV
 * publicado no perfil (sem a placa). As regras conferem o mesmo.
 */
export async function recalcularSelo(uid: string) {
  const [perfilSnap, docs] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(query(collection(db, 'verificacaoDocs'), where('uid', '==', uid))),
  ]);
  const perfil = perfilSnap.data() as Perfil;
  const lista = docs.docs.map((x) => x.data() as DocVerificacao);
  const aprovados = new Set(lista.filter((x) => x.status === 'aprovado').map((x) => x.tipo));
  const verificado = docsObrigatorios(perfil).every((t) => aprovados.has(t));
  const crlv = lista.find((x) => x.tipo === 'crlv' && x.status === 'aprovado');
  const transporteOk = DOCS_TRANSPORTE.every((t) => aprovados.has(t)) && !!crlv?.veiculo;
  const mudancas: Partial<Perfil> = {};
  if (perfil.verificado !== verificado) mudancas.verificado = verificado;
  if ((perfil.transporteOk ?? false) !== transporteOk) mudancas.transporteOk = transporteOk;
  if (transporteOk && crlv?.veiculo) {
    const { modelo, cor, ano } = crlv.veiculo;
    const v = perfil.veiculo;
    if (!v || v.modelo !== modelo || v.cor !== cor || v.ano !== ano) mudancas.veiculo = { modelo, cor, ano };
  }
  if (Object.keys(mudancas).length) await updateDoc(doc(db, 'users', uid), mudancas);
  return verificado;
}
