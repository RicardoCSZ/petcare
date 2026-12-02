import { EmailAuthProvider, deleteUser, reauthenticateWithCredential, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';

import { db } from './firebase';
import { apagarAcessos } from './acessos';
import { limparFamilia } from './familia';
import { reautenticarGoogle, sairDoGoogle } from './googleAuth';
import { statusFinais } from './format';
import type { Pedido } from './types';

/**
 * Exclusão de conta pelo próprio app (exigência da Google Play e direito do titular na LGPD).
 * Sem servidor: o aparelho apaga, um a um, os documentos que as regras deixam o dono apagar,
 * e por último o login. Pedidos e mensagens ficam no histórico da outra parte (ver termos, item 9).
 */

export const TIPOS_DOC = ['identidade', 'selfie', 'antecedentes', 'residencia', 'cnh'] as const;
export const NOME_REMOVIDO = 'Usuário removido';

export const entrouComSenha = (user: User) => user.providerData.some((p) => p.providerId === 'password');

/** Pedidos que ainda não terminaram (bloqueiam a exclusão). */
export async function pedidosAtivos(uid: string) {
  const [comoTutor, comoPrestador] = await Promise.all(
    (['tutorId', 'prestadorId'] as const).map((campo) => getDocs(query(collection(db, 'pedidos'), where(campo, '==', uid)))),
  );
  return [...comoTutor.docs, ...comoPrestador.docs]
    .map((d) => ({ id: d.id, ...d.data() }) as Pedido)
    .filter((p) => !statusFinais.includes(p.status));
}

/** O Firebase só exclui o login com uma autenticação recente: senha de novo, ou o Google de novo. */
export async function confirmarIdentidade(user: User, senha: string): Promise<boolean> {
  if (entrouComSenha(user)) {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', senha));
    return true;
  }
  return reautenticarGoogle(user);
}

/** Chamar só depois de confirmarIdentidade e sem pedidos ativos. */
export async function excluirConta(user: User) {
  const uid = user.uid;
  if ((await pedidosAtivos(uid)).length) {
    throw Object.assign(new Error('pedidos ativos'), { code: 'conta/pedidos-ativos' });
  }

  // Sem selo antes de apagar os documentos (as regras só deixam apagar documentos sem o selo).
  const perfil = await getDoc(doc(db, 'users', uid));
  if (perfil.data()?.verificado) await updateDoc(perfil.ref, { verificado: false });
  // Co-tutores: sai da família que acompanha e desfaz a própria (antes do pushTokens, que a limpeza usa).
  await limparFamilia(uid, perfil.data()?.familiaDe);
  await apagarAcessos(uid).catch(() => {});
  // Indique e ganhe: a própria indicação e o próprio código (um bônus não resgatado se perde).
  const codigos = await getDocs(query(collection(db, 'codigosIndicacao'), where('uid', '==', uid))).catch(() => null);
  // Lembretes de saúde dos pets e comprovantes de Pix (antes dos pets: as regras leem o pet).
  const [saude, comprovantes] = await Promise.all([
    getDocs(query(collection(db, 'lembretesSaude'), where('donoId', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'comprovantesPix'), where('tutorId', '==', uid))).catch(() => null),
  ]);
  await Promise.all([...(saude?.docs ?? []), ...(comprovantes?.docs ?? [])].map((d) => deleteDoc(d.ref).catch(() => {})));
  await Promise.all([deleteDoc(doc(db, 'indicacoes', uid)).catch(() => {}), ...(codigos?.docs ?? []).map((d) => deleteDoc(d.ref).catch(() => {}))]);

  const [pets, privados, reviews, reviewsLoja, notificacoes, chamados] = await Promise.all([
    getDocs(query(collection(db, 'pets'), where('donoId', '==', uid))),
    getDocs(query(collection(db, 'pedidoPrivado'), where('tutorId', '==', uid))),
    getDocs(query(collection(db, 'reviews'), where('tutorId', '==', uid))),
    getDocs(query(collection(db, 'avaliacoesLoja'), where('tutorId', '==', uid))),
    getDocs(query(collection(db, 'notificacoes'), where('paraUid', '==', uid))),
    getDocs(query(collection(db, 'suporte'), where('uid', '==', uid))),
  ]);
  // Chamados do suporte: mensagens primeiro (as regras leem o chamado para autorizar).
  await Promise.all(
    chamados.docs.map(async (c) => {
      const msgs = await getDocs(collection(db, 'suporte', c.id, 'mensagens'));
      await Promise.all(msgs.docs.map((m) => deleteDoc(m.ref)));
      await deleteDoc(c.ref);
    }),
  );

  // Um por vez em paralelo (não em lote): várias regras leem o pedido, e um lote estouraria o limite de leituras.
  await Promise.all([
    ...pets.docs.map((d) => deleteDoc(d.ref)),
    ...privados.docs.map((d) => deleteDoc(d.ref)),
    ...notificacoes.docs.map((d) => deleteDoc(d.ref)),
    ...[...reviews.docs, ...reviewsLoja.docs].map((d) => updateDoc(d.ref, { tutorNome: NOME_REMOVIDO })),
    ...TIPOS_DOC.flatMap((t) => [deleteDoc(doc(db, 'verificacaoImagens', `${uid}_${t}`)), deleteDoc(doc(db, 'verificacaoDocs', `${uid}_${t}`))]),
    ...['contacts', 'pushTokens', 'favoritos', 'consents', 'respostasRapidas'].map((c) => deleteDoc(doc(db, c, uid))),
    deleteDoc(doc(db, 'recebedores', uid)).catch(() => {}),
  ]);
  // Pet shop: a loja sai junto (as regras deixam o dono apagar).
  await deleteDoc(doc(db, 'petShops', uid)).catch(() => {});
  // Perfil por último: as regras acima não dependem dele, mas assim nada fica órfão se algo falhar antes.
  await deleteDoc(doc(db, 'users', uid));
  await deleteUser(user);
  await sairDoGoogle();
}
