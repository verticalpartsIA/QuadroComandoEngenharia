export type Situacao = 'pendente' | 'aprovado' | 'recusado' | 'suspenso'
export type Perfil = 'cliente' | 'tecnico' | 'producao' | 'admin'

export interface Cadastro {
  id: string
  email: string
  full_name: string
  company: string
  requested_type: Exclude<Perfil, 'admin'>
  order_ref: string
  status: Situacao
  role: Perfil | null
  created_at: string
}

export const NOME_PERFIL: Record<Perfil, string> = {
  cliente: 'Cliente',
  tecnico: 'Técnico de campo',
  producao: 'Produção VerticalParts',
  admin: 'Administrador',
}

export type Area = 'assistente' | 'aguardando' | 'admin'

/**
 * Decide a tela. Isto é só navegação: quem protege os dados é o RLS no banco.
 * Retorna null quando pode ficar, ou o caminho para onde ir.
 */
export function redirecionar(area: Area, logado: boolean, cadastro: Cadastro | null): string | null {
  if (!logado) return '/entrar'
  const aprovado = cadastro?.status === 'aprovado'
  if (area === 'aguardando') return aprovado ? '/assistente' : null
  if (!aprovado) return '/aguardando'
  if (area === 'admin' && cadastro?.role !== 'admin') return '/assistente'
  return null
}

export type TipoLink = 'email' | 'recovery'

/**
 * Lê o link do e-mail. Os dados vêm depois do #, parte que o navegador não envia ao servidor.
 */
export function lerLink(hash: string): { tokenHash: string; tipo: TipoLink } | null {
  const dados = new URLSearchParams(hash.replace(/^#/, ''))
  const tokenHash = dados.get('token_hash')
  const tipo = dados.get('type')
  if (!tokenHash || (tipo !== 'email' && tipo !== 'recovery')) return null
  return { tokenHash, tipo }
}

const ERROS: [RegExp, string][] = [
  [/different from the old password/i, 'A nova senha precisa ser diferente da atual.'],
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail pelo link que enviamos.'],
  [/rate limit|too many/i, 'Muitas tentativas. Aguarde alguns minutos.'],
  [/password.*(least|short|weak|pwned)|weak.*password/i, 'Senha fraca. Use pelo menos 10 caracteres e evite senhas comuns.'],
  [/captcha/i, 'Não foi possível validar a verificação de segurança. Tente de novo.'],
  [/not authorized|sending.*email|error sending/i, 'Não conseguimos enviar o e-mail. Fale com a VerticalParts.'],
  [/signups? not allowed|signups? (are )?disabled/i, 'O cadastro está fechado no momento.'],
]

export function mensagemDeErro(mensagem: string): string {
  return ERROS.find(([re]) => re.test(mensagem))?.[1] ?? 'Não foi possível concluir. Tente novamente.'
}
