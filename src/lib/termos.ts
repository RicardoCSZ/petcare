import { doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { db } from './firebase';

/** Mude a data quando os termos mudarem: todo mundo aceita a nova versão na próxima abertura. */
export const VERSAO_TERMOS = '2026-12-02d';

/** Troque pelo e-mail real de atendimento antes de publicar nas lojas. */
export const EMAIL_SUPORTE = 'suporte@petcare.app';

export interface Consentimento {
  versao: string;
  aceitoEm?: Timestamp;
}

/** consents/{uid}: versão dos termos aceita e quando (hora do servidor). */
export function watchConsentimento(uid: string, cb: (c: Consentimento | null) => void) {
  return onSnapshot(
    doc(db, 'consents', uid),
    (snap) => cb(snap.exists() ? (snap.data() as Consentimento) : null),
    () => cb(null),
  );
}

export function aceitarTermos(uid: string) {
  return setDoc(doc(db, 'consents', uid), { versao: VERSAO_TERMOS, aceitoEm: serverTimestamp() });
}

export const TERMOS: { titulo: string; texto: string }[] = [
  {
    titulo: '1. O que é o Petrilha',
    texto:
      'O Petrilha é uma plataforma que aproxima tutores de pets e prestadores de serviço: passeadores, motoristas que levam o pet ao pet shop e cuidadores (pet sitters). O Petrilha não é empregador dos prestadores e não presta, ele próprio, os serviços. A contratação acontece diretamente entre o tutor e o prestador.',
  },
  {
    titulo: '2. Conta',
    texto:
      'Para usar o app é preciso ter 18 anos ou mais e informar dados verdadeiros. Você é responsável pelo uso da sua conta e deve manter sua senha em sigilo. Você pode excluir sua conta a qualquer momento em Perfil › Excluir conta.',
  },
  {
    titulo: '3. Valores e pagamento',
    texto:
      'Os valores mostrados no app são calculados a partir dos preços informados pelo prestador. O pagamento é feito pelo app, por Pix, depois que o prestador aceita o pedido, e o serviço só começa depois do pagamento confirmado. O Petrilha cobra uma comissão das duas partes: o tutor paga, além do preço do serviço, uma taxa de serviço de 5%; o prestador recebe o preço do serviço menos uma comissão de 8%. Os dois valores aparecem no pedido antes de qualquer pagamento. O tutor paga por Pix para a conta do Petrilha; depois que o serviço é concluído, o Petrilha envia a parte do prestador por Pix para a chave que ele cadastrar no app. Pedido pago que for cancelado, recusado ou expirar sem o serviço acontecer tem o valor devolvido ao tutor pelo Pix. Pacotes de passeio: o tutor pode comprar 4, 8 ou 12 passeios com o mesmo prestador e a mesma duração, com desconto de 5%, 10% ou 15%, pagos de uma vez por Pix. Cada passeio pedido a esse prestador usa um crédito; os créditos valem por 90 dias a partir da confirmação do pagamento, e um passeio cancelado, recusado ou expirado devolve o crédito. Créditos não usados podem ser devolvidos proporcionalmente mediante pedido ao suporte. Serviços no pet shop (banho, tosa e outros) são pagos diretamente no pet shop.',
  },
  {
    titulo: '4. Compromissos do prestador',
    texto:
      'Informar dados, experiência e documentos verdadeiros; cumprir os serviços aceitos; fazer check-in ao buscar o pet e check-out ao devolvê-lo, no endereço do tutor; conduzir o pet sempre com coleira e guia e nunca soltá-lo em via pública; não dar alimentos, petiscos ou remédios sem autorização do tutor; avisar o tutor imediatamente sobre qualquer incidente (fuga, briga, ferimento, mal-estar); usar as fotos do serviço apenas para mostrar o pet ao tutor. No transporte ao pet shop: ter CNH válida e usar carro próprio ou autorizado, com documentação (CRLV) e licenciamento em dia, o mesmo carro aprovado no app; levar o pet em caixa de transporte ou com cinto pet, nunca solto, no colo do motorista ou no porta-malas; dirigir respeitando as leis de trânsito. O transporte só é liberado depois que a CNH e o CRLV são aprovados pela equipe do Petrilha.',
  },
  {
    titulo: '5. Compromissos do tutor',
    texto:
      'Informar com precisão porte, temperamento, vacinas e necessidades especiais do pet, inclusive se ele é reativo ou agressivo com pessoas ou outros animais; manter as vacinas em dia; entregar o pet com coleira e guia em bom estado; manter endereço e telefone atualizados; cumprir o que foi combinado com o prestador.',
  },
  {
    titulo: '6. Verificação e avaliações',
    texto:
      'O selo "Verificado" indica que os documentos enviados pelo prestador foram conferidos pela equipe do Petrilha. Para confirmar que quem envia os documentos é o titular, o rosto da selfie é comparado automaticamente com a foto do documento de identidade (reconhecimento facial); o resultado só auxilia a equipe, que toma a decisão final. Ele não garante a conduta do prestador nem substitui a avaliação do próprio tutor. As avaliações são feitas pelo tutor depois de um serviço concluído e devem ser verdadeiras e respeitosas.',
  },
  {
    titulo: '7. Cancelamentos',
    texto:
      'O tutor pode cancelar um pedido que ainda aguarda resposta a qualquer momento. Depois do aceite, pode cancelar até 30 minutos antes do horário; se o serviço não tiver começado até 1 hora depois do horário, pode cancelar de novo. Se o Pix já tiver sido pago, o valor é devolvido ao tutor. O prestador pode recusar pedidos. Pedidos não respondidos em 48 horas (ou até o horário do serviço, o que vier antes) expiram e o horário é liberado. Cancelamentos depois do aceite e pedidos sem resposta aparecem nas estatísticas do perfil do prestador. O prestador deve finalizar o serviço no app ao terminar; um serviço que continuar em andamento 12 horas depois do horário previsto de término é encerrado automaticamente como concluído, e o tutor pode avaliá-lo ou relatar um problema.',
  },
  {
    titulo: '8. Privacidade e proteção de dados (LGPD)',
    texto:
      'Tratamos os dados necessários para o app funcionar: nome, foto, e-mail, telefone, endereço e CEP; os dados dos seus pets; as fotos enviadas durante os serviços e as mensagens do chat. Dos prestadores, também o CPF e as fotos dos documentos de verificação (identidade, selfie, comprovante de residência, antecedentes, CNH e documento do carro), que só a equipe de verificação vê. Com o consentimento do prestador, dado ao aceitar estes termos, a selfie e a foto do documento de identidade são processadas pelo serviço de reconhecimento facial da Amazon Web Services (AWS), que pode operar fora do Brasil, apenas para comparar os dois rostos (dado biométrico, LGPD art. 11); a AWS não guarda as imagens e o resultado só é visto pela equipe de verificação. O prestador que não quiser essa comparação pode pedir a análise apenas manual pelo contato abaixo. Para o transporte, o modelo, a cor e o ano do carro aparecem no perfil público do motorista; a placa só é mostrada ao tutor depois que o motorista aceita o pedido. Seu endereço só é liberado ao prestador depois que ele aceita o pedido, e apenas enquanto o serviço está em andamento. Seu telefone não é mostrado a prestadores, lojas nem tutores: o contato é pelo chat do app, e só a equipe do Petrilha o vê, para validar o cadastro e em caso de problema. A localização do prestador é lida no check-in e no check-out (só a distância até o endereço do tutor é guardada) e, durante passeios e transportes, compartilhada ao vivo com o tutor daquele pedido, com o trajeto salvo no pedido. O perfil guarda só o centro do bairro, usado para mostrar a distância aproximada até o prestador. Para o pagamento, guardamos os dados do Pix (valor, identificador e, do prestador, a chave Pix e o nome do titular para o repasse). Os dados ficam armazenados no Google Firebase, a comparação facial é feita pela AWS, e as notificações são entregues pelo serviço da Expo. Você pode pedir acesso, correção ou exclusão dos seus dados (LGPD, art. 18).',
  },
  {
    titulo: '9. Exclusão da conta',
    texto:
      'Ao excluir a conta, apagamos seu perfil, login, pets, telefone, endereço, favoritos, documentos de verificação e aparelhos cadastrados para notificação. Pedidos já realizados e mensagens trocadas continuam no histórico da outra pessoa envolvida, com o seu nome, e suas avaliações passam a aparecer como de "Usuário removido". A exclusão só é possível sem pedidos em andamento.',
  },
  {
    titulo: '10. Emergências',
    texto:
      'O Petrilha não é um serviço de emergência. Se o pet se ferir ou passar mal, procure um veterinário de plantão e avise o tutor imediatamente. Em situações de risco a pessoas, ligue 190 (Polícia) ou 192 (SAMU).',
  },
  {
    titulo: '11. Alterações',
    texto: 'Estes termos podem ser atualizados. Quando isso acontecer, o app pedirá que você leia e aceite a nova versão para continuar usando.',
  },
  {
    titulo: '12. Contato',
    texto: `Problemas num serviço podem ser relatados no próprio pedido ("Relatar um problema"): só a equipe do Petrilha vê o relato. Dúvidas, pedidos sobre seus dados ou denúncias: ${EMAIL_SUPORTE}.`,
  },
];
