import { create } from 'zustand';
import type { AuthState } from '../types';
import { entrar, lerAcesso, type Acesso } from '../auth/acesso';
import { clienteAuth, supabase } from '../auth/cliente';

// Restos do login antigo, que liberava acesso sem senha válida.
localStorage.removeItem('imip_token');
localStorage.removeItem('imip_user');

const estado = (a: Acesso) =>
  a.tipo === 'dentro'
    ? { situacao: 'dentro' as const, user_id: a.userId, role: a.role }
    : { situacao: 'fora' as const, user_id: null, role: null };

export const useAuthStore = create<AuthState>()((set) => ({
  situacao: 'carregando',
  user_id: null,
  role: null,

  carregar: async () => set(estado(await lerAcesso(clienteAuth))),

  login: async (email, senha) => set(estado(await entrar(clienteAuth, email, senha))),

  logout: async () => {
    set(estado({ tipo: 'fora' }));
    await supabase?.auth.signOut();
  },
}));

// Sessão encerrada em outra aba ou expirada: sai na hora.
supabase?.auth.onAuthStateChange((evento) => {
  if (evento === 'SIGNED_OUT') useAuthStore.setState(estado({ tipo: 'fora' }));
});

void useAuthStore.getState().carregar();
