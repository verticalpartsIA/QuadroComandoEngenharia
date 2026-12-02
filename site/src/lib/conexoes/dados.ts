// Leitura e gravação das conexões por obra (migração 20261202000001_conexoes.sql). Nomes de coluna do banco.
import type { SupabaseClient } from '@supabase/supabase-js'
import { lerPaginas } from '../quadro/dados.ts'

export interface Obra {
  id: number
  modelo_id: number
  nome: string
  descricao: string
  encerrada: boolean
  criada_em: string
  criada_por: string | null
  criada_por_nome: string
  // preenchidos pelo banco (só leitura): quem encerrou e quem reabriu por último
  encerrada_em: string | null
  encerrada_por_nome: string
  reaberta_em: string | null
  reaberta_por_nome: string
}

export interface Modelo {
  id: number
  titulo: string
  subtitulo: string
  rodape: string
}

export interface Bloco {
  id: number
  modelo_id: number
  numero: number
  titulo: string
  regra: string
  gate: string
}

/** Uma ligação na cópia de uma obra. */
export interface Linha {
  id: number
  obra_id: number
  bloco: number
  ordem: number
  tag: string
  rede: string
  orig: string
  borne_orig: string
  term_orig: string
  dest: string
  borne_dest: string
  term_dest: string
  cor: string
  mm2: number
  corte: string
  obs_manual: string
  perigo: boolean
  alerta: boolean
  montado: boolean
  obs: string
  alterada: boolean
  /** O primeiro valor de cada campo de ligação já alterado. */
  antes: Record<string, string | number> | null
  retirada: boolean
  versao: number
}

/** Uma entrada do histórico: só os campos que mudaram. Só o administrador lê; para os outros a lista vem vazia. */
export interface Evento {
  id: number
  obra_id: number
  linha_id: number
  quando: string
  quem: string | null
  quem_nome: string
  origem: 'tela' | 'ia_chat' | 'banco'
  antes: Record<string, unknown>
  depois: Record<string, unknown>
  motivo: string
}

const OBRA =
  'id, modelo_id, nome, descricao, encerrada, criada_em, criada_por, criada_por_nome, ' +
  'encerrada_em, encerrada_por_nome, reaberta_em, reaberta_por_nome'
const LINHA =
  'id, obra_id, bloco, ordem, tag, rede, orig, borne_orig, term_orig, dest, borne_dest, term_dest, cor, mm2, ' +
  'corte, obs_manual, perigo, alerta, montado, obs, alterada, antes, retirada, versao'

// A paginação é sempre pelo id (lerPaginas exige chave que só cresce); a ordem da tela se aplica depois.
const lerTodas = <T>(cliente: SupabaseClient, tabela: string, colunas: string, coluna?: string, valor?: number) =>
  lerPaginas<T>(
    tabela,
    (de, ate) => {
      const consulta = cliente.from(tabela).select(colunas)
      return (coluna ? consulta.eq(coluna, valor!) : consulta).order('id').range(de, ate)
    },
    (linha) => (linha as { id?: unknown }).id,
  )

async function lerUma<T>(cliente: SupabaseClient, tabela: string, colunas: string, id: number): Promise<T> {
  const { data, error } = await cliente.from(tabela).select(colunas).eq('id', id).maybeSingle()
  if (error) throw error
  // Com RLS, o que não se pode ler não é erro: só vem vazio.
  if (!data) throw new Error(`Leitura de ${tabela} sem dados.`)
  return data as T
}

/** Todas as obras, em ordem de nome. */
export async function listarObras(cliente: SupabaseClient): Promise<Obra[]> {
  const obras = await lerTodas<Obra>(cliente, 'conexoes_obras', OBRA)
  return obras.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Tudo ou nada: qualquer erro lança, porque uma obra lida pela metade esconderia ligações. */
export async function lerObra(
  cliente: SupabaseClient,
  obraId: number,
): Promise<{ obra: Obra; modelo: Modelo; blocos: Bloco[]; linhas: Linha[] }> {
  const obra = await lerUma<Obra>(cliente, 'conexoes_obras', OBRA, obraId)
  const [modelo, blocos, linhas] = await Promise.all([
    lerUma<Modelo>(cliente, 'conexoes_modelos', 'id, titulo, subtitulo, rodape', obra.modelo_id),
    lerTodas<Bloco>(
      cliente, 'conexoes_blocos', 'id, modelo_id, numero, titulo, regra, gate', 'modelo_id', obra.modelo_id,
    ),
    lerTodas<Linha>(cliente, 'conexoes_obra_linhas', LINHA, 'obra_id', obraId),
  ])
  blocos.sort((a, b) => a.numero - b.numero)
  // ordem pode se repetir: o id desempata
  linhas.sort((a, b) => a.bloco - b.bloco || a.ordem - b.ordem || a.id - b.id)
  return { obra, modelo, blocos, linhas }
}

/** O banco escolhe o modelo vigente e copia as linhas. Só conta como criada se a linha voltou. */
export async function criarObra(
  cliente: SupabaseClient,
  nome: string,
  descricao: string,
): Promise<{ id: number } | { erro: 'nome_repetido' | 'sem_modelo' | 'falhou' }> {
  try {
    const { data, error } = await cliente.from('conexoes_obras').insert({ nome, descricao }).select('id')
    if (error?.code === '23505') return { erro: 'nome_repetido' }
    // 23514 também é o de nome vazio: quem distingue é a mensagem do gatilho.
    if (error?.code === '23514' && error.message.includes('não há modelo de conexões')) return { erro: 'sem_modelo' }
    return !error && data?.length ? { id: (data[0] as { id: number }).id } : { erro: 'falhou' }
  } catch {
    return { erro: 'falhou' }
  }
}

/**
 * Grava o ✓ ou a observação, só sobre a versão que foi lida: assim uma marca não volta para uma linha que mudou
 * depois da leitura. "salvo" só se a linha voltou; "conflito" se ela não voltou e hoje está em outra versão.
 * Nunca lança.
 */
export async function gravarLinha(
  cliente: SupabaseClient,
  id: number,
  versao: number,
  campos: { montado: boolean } | { obs: string },
): Promise<{ tipo: 'salvo'; linha: Linha } | { tipo: 'conflito' } | { tipo: 'falhou' }> {
  try {
    const { data, error } = await cliente
      .from('conexoes_obra_linhas')
      .update(campos)
      .eq('id', id)
      .eq('versao', versao)
      .select(LINHA)
    if (!error && data?.length) return { tipo: 'salvo', linha: data[0] as unknown as Linha }
    const atual = await cliente.from('conexoes_obra_linhas').select('versao').eq('id', id).maybeSingle()
    const mudou = !atual.error && !!atual.data && (atual.data as { versao: number }).versao !== versao
    return { tipo: mudou ? 'conflito' : 'falhou' }
  } catch {
    return { tipo: 'falhou' }
  }
}

/** Encerra ou reabre (reabrir, o banco só aceita do administrador). true só se a linha voltou. Nunca lança. */
export async function mudarEncerramento(
  cliente: SupabaseClient,
  obraId: number,
  encerrada: boolean,
): Promise<boolean> {
  try {
    const { data, error } = await cliente.from('conexoes_obras').update({ encerrada }).eq('id', obraId).select('id')
    return !error && !!data?.length
  } catch {
    return false
  }
}

/** Histórico de uma linha, do mais antigo ao mais novo. */
export async function lerHistorico(cliente: SupabaseClient, linhaId: number): Promise<Evento[]> {
  return lerTodas<Evento>(
    cliente,
    'conexoes_historico',
    'id, obra_id, linha_id, quando, quem, quem_nome, origem, antes, depois, motivo',
    'linha_id',
    linhaId,
  )
}
