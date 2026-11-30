import { createClient } from '@supabase/supabase-js';
import type { ClienteAuth } from './acesso';

// Só a chave pública. Nunca service_role no navegador.
const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** null quando falta configuração: nesse caso ninguém entra. */
export const supabase = url && chave ? createClient(url, chave) : null;
export const clienteAuth = supabase as unknown as ClienteAuth | null;
