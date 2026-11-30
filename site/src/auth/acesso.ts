/**
 * Regras de entrada na plataforma. Na dúvida, fica de fora.
 * Entra só quem tem sessão válida no Supabase e cadastro aprovado em public.profiles.
 *
 * Isto protege as telas. Quem protege os dados é o RLS no banco.
 */
export type Acesso = { tipo: 'dentro'; userId: string; role: string } | { tipo: 'fora' };

export interface Perfil {
  status: string;
  role: string | null;
}

type Erro = { message: string } | null;

/** Só o que usamos do cliente do Supabase (facilita testar). */
export interface ClienteAuth {
  auth: {
    signInWithPassword(c: { email: string; password: string }): Promise<{ data: { user: { id: string } | null }; error: Erro }>;
    getSession(): Promise<{ data: { session: { user: { id: string } } | null }; error: Erro }>;
    signOut(): Promise<{ error: Erro }>;
  };
  from(tabela: 'profiles'): {
    select(colunas: string): {
      eq(coluna: string, valor: string): { maybeSingle(): PromiseLike<{ data: Perfil | null; error: Erro }> };
    };
  };
}

const FORA: Acesso = { tipo: 'fora' };
const NAO_ENTROU = 'Não foi possível entrar. Tente novamente.';

export function avaliarAcesso(userId: string | null, perfil: Perfil | null): Acesso {
  if (!userId || perfil?.status !== 'aprovado' || !perfil.role) return FORA;
  return { tipo: 'dentro', userId, role: perfil.role };
}

async function lerPerfil(cliente: ClienteAuth, userId: string): Promise<Perfil | null> {
  const { data, error } = await cliente.from('profiles').select('status, role').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Quem está na sessão atual. Qualquer falha conta como fora. */
export async function lerAcesso(cliente: ClienteAuth | null): Promise<Acesso> {
  if (!cliente) return FORA;
  try {
    const { data, error } = await cliente.auth.getSession();
    const userId = error ? null : (data.session?.user.id ?? null);
    return userId ? avaliarAcesso(userId, await lerPerfil(cliente, userId)) : FORA;
  } catch {
    return FORA;
  }
}

/** Entra ou lança um erro com a mensagem para a tela. */
export async function entrar(cliente: ClienteAuth | null, email: string, senha: string): Promise<Acesso> {
  if (!cliente) throw new Error('O acesso ainda não está configurado.');
  let resposta;
  try {
    resposta = await cliente.auth.signInWithPassword({ email: email.trim(), password: senha });
  } catch {
    throw new Error(NAO_ENTROU);
  }
  const userId = resposta.data.user?.id;
  if (resposta.error || !userId) {
    throw new Error(
      /invalid login credentials/i.test(resposta.error?.message ?? '') ? 'E-mail ou senha incorretos.' : NAO_ENTROU,
    );
  }

  let acesso: Acesso;
  try {
    acesso = avaliarAcesso(userId, await lerPerfil(cliente, userId));
  } catch {
    await cliente.auth.signOut();
    throw new Error(NAO_ENTROU);
  }
  if (acesso.tipo === 'fora') {
    await cliente.auth.signOut();
    throw new Error('Seu acesso ainda não está liberado. Fale com a VerticalParts.');
  }
  return acesso;
}
