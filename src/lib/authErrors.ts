const messages: Record<string, string> = {
  'auth/invalid-email': 'E-mail inválido.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/account-exists-with-different-credential': 'Este e-mail já tem conta com senha. Entre com e-mail e senha.',
  'auth/unauthorized-domain': 'Login com Google não autorizado neste endereço.',
  'auth/user-mismatch': 'Escolha a mesma conta Google com que você entrou.',
  'auth/requires-recent-login': 'Por segurança, confirme sua identidade de novo.',
  'google/indisponivel': 'Login com Google funciona no app instalado (não no Expo Go). Use e-mail e senha por enquanto.',
};

export function authErrorMessage(e: unknown) {
  const code = (e as { code?: string })?.code ?? '';
  return messages[code] ?? 'Não foi possível concluir. Tente novamente.';
}
