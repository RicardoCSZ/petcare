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
import { db } from './firebase';
import type { Perfil } from './types';

/**
 * Documentos de verificação do prestador.
 * - verificacaoDocs/{uid}_{tipo}: status (dono e admins leem). O de identidade guarda também o CPF.
 * - verificacaoImagens/{uid}_{tipo}: a foto em JPEG data URI, separada para a fila do admin
 *   listar sem baixar todas as imagens (sem Storage no plano Spark).
 * O selo `verificado` só é aceito pelas regras com os obrigatórios aprovados.
 */

export type TipoDoc = 'identidade' | 'selfie' | 'antecedentes' | 'residencia' | 'cnh';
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
];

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
  motivo?: string;
  enviadoEm?: Timestamp;
  analisadoEm?: Timestamp;
}

/** Legível o bastante para ler uma certidão, pequeno o bastante para um documento do Firestore. */
export const IMAGEM_DOC = { largura: 1400, qualidade: 0.6 };
export const MAX_IMAGEM = 900_000;

const idDoc = (uid: string, tipo: TipoDoc) => `${uid}_${tipo}`;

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
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DocVerificacao)));
}

export async function enviarDoc(uid: string, nome: string, tipo: TipoDoc, imagem: string, cpf?: string) {
  if (imagem.length > MAX_IMAGEM) throw new Error('muito-grande');
  const id = idDoc(uid, tipo);
  const batch = writeBatch(db);
  batch.set(doc(db, 'verificacaoImagens', id), { uid, imagem });
  batch.set(doc(db, 'verificacaoDocs', id), {
    uid,
    nome,
    tipo,
    status: 'pendente',
    enviadoEm: serverTimestamp(),
    ...(tipo === 'identidade' && { cpf: (cpf ?? '').replace(/\D/g, '') }),
  });
  await batch.commit();
}

export async function getImagemDoc(id: string) {
  const snap = await getDoc(doc(db, 'verificacaoImagens', id));
  return (snap.data()?.imagem as string | undefined) ?? null;
}

// ---------- Admin ----------

export function watchDocsPendentes(cb: (docs: DocVerificacao[]) => void) {
  const q = query(collection(db, 'verificacaoDocs'), where('status', '==', 'pendente'));
  return onSnapshot(q, (snap) =>
    cb(
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as DocVerificacao)
        .sort((a, b) => (a.enviadoEm?.toMillis() ?? 0) - (b.enviadoEm?.toMillis() ?? 0)),
    ),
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

/** Selo = todos os obrigatórios aprovados (as regras conferem o mesmo). */
export async function recalcularSelo(uid: string) {
  const [perfilSnap, docs] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(query(collection(db, 'verificacaoDocs'), where('uid', '==', uid))),
  ]);
  const perfil = perfilSnap.data() as Perfil;
  const aprovados = new Set(docs.docs.filter((x) => x.data().status === 'aprovado').map((x) => x.data().tipo as TipoDoc));
  const verificado = docsObrigatorios(perfil).every((t) => aprovados.has(t));
  if (perfil.verificado !== verificado) await updateDoc(doc(db, 'users', uid), { verificado });
  return verificado;
}
