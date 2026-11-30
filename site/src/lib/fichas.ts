import type { SupabaseClient } from '@supabase/supabase-js'
import { decidirResposta, extrairCodigos, type Ficha, type Resultado } from './codigo.ts'

export type FichaCompleta = Ficha & { termos: string; publico: 'todos' | 'interno'; versao: number }

export async function aprovarFichas(cliente: SupabaseClient, ids: number[]) {
  if (!ids.length) return { aprovadas: [] as number[], falharam: [] as number[] }
  // Com RLS uma negação não é erro: só o que voltar foi de fato aprovado.
  const { data, error } = await cliente
    .from('fichas')
    .update({ status: 'aprovada' })
    .in('id', ids)
    .eq('status', 'rascunho')
    .select('id')
  const voltaram = new Set(error ? [] : (data as { id: number }[] | null)?.map((f) => f.id))
  return { aprovadas: ids.filter((i) => voltaram.has(i)), falharam: ids.filter((i) => !voltaram.has(i)) }
}

export async function buscarPorCodigo(cliente: SupabaseClient, texto: string): Promise<Resultado> {
  const codigos = extrairCodigos(texto)
  if (!codigos.length) return decidirResposta(codigos, [])
  const { data, error } = await cliente
    .from('fichas')
    .select('id, equipamento, codigo, titulo, resposta, status')
    .eq('status', 'aprovada')
    .in('codigo', codigos)
    .order('equipamento')
  if (error) throw error
  return decidirResposta(codigos, (data ?? []) as Ficha[])
}
