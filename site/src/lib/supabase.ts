import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** null quando faltam as variáveis de ambiente: o site abre e avisa, em vez de ficar em branco. */
export const supabase = url && chave ? createClient(url, chave) : null
