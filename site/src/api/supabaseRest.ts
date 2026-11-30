/**
 * Cliente PostgREST direto para o banco oficial do QuadroComandoEngenharia:
 * https://udztutvvmnnvfqklucya.supabase.co
 *
 * Respeita a Constituição (CLAUDE.md):
 * - Nunca armazena service_role no frontend.
 * - Usa VITE_SUPABASE_URL (padrão https://udztutvvmnnvfqklucya.supabase.co) e
 *   VITE_SUPABASE_ANON_KEY (ou chave pública salva em localStorage 'vp_qce_supabase_anon_key').
 */
import axios from 'axios';

export const SUPABASE_PROJECT_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://udztutvvmnnvfqklucya.supabase.co';

export function getSupabaseAnonKey(): string {
  return (
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    localStorage.getItem('vp_qce_supabase_anon_key') ||
    ''
  );
}

export function isSupabaseDirectConfigured(): boolean {
  return Boolean(SUPABASE_PROJECT_URL && getSupabaseAnonKey());
}

export async function supabaseRestGet<T>(tableAndQuery: string): Promise<T> {
  const anonKey = getSupabaseAnonKey();
  if (!anonKey) {
    throw new Error('VITE_SUPABASE_ANON_KEY não configurada');
  }
  const response = await axios.get<T>(`${SUPABASE_PROJECT_URL}/rest/v1/${tableAndQuery}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });
  return response.data;
}

export async function supabaseRestPost<T>(
  table: string,
  payload: unknown,
): Promise<T> {
  const anonKey = getSupabaseAnonKey();
  if (!anonKey) {
    throw new Error('VITE_SUPABASE_ANON_KEY não configurada');
  }
  const response = await axios.post<T>(`${SUPABASE_PROJECT_URL}/rest/v1/${table}`, payload, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
  });
  return Array.isArray(response.data) ? response.data[0] : response.data;
}
