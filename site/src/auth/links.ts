export type TipoLink = 'email' | 'recovery';

/** Lê o link do e-mail. Os dados vêm depois do #, parte que o navegador não envia ao servidor. */
export function lerLink(hash: string): { tokenHash: string; tipo: TipoLink } | null {
  const dados = new URLSearchParams(hash.replace(/^#/, ''));
  const tokenHash = dados.get('token_hash');
  const tipo = dados.get('type');
  if (!tokenHash || (tipo !== 'email' && tipo !== 'recovery')) return null;
  return { tokenHash, tipo };
}

const ERROS: [RegExp, string][] = [
  [/different from the old password/i, 'A nova senha precisa ser diferente da atual.'],
  [/rate limit|too many/i, 'Muitas tentativas. Aguarde alguns minutos.'],
  [/password.*(least|short|weak|pwned)|weak.*password/i, 'Senha fraca. Use pelo menos 10 caracteres e evite senhas comuns.'],
  [/captcha/i, 'Não foi possível validar a verificação de segurança. Tente de novo.'],
  [/not authorized|sending.*email|error sending/i, 'Não conseguimos enviar o e-mail. Fale com a VerticalParts.'],
  [/signups? not allowed|signups? (are )?disabled/i, 'O cadastro está fechado no momento.'],
];

export function mensagemDeErro(mensagem: string): string {
  return ERROS.find(([re]) => re.test(mensagem))?.[1] ?? 'Não foi possível concluir. Tente novamente.';
}
