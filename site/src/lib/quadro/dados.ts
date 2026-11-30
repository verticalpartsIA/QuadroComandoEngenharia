import type { SupabaseClient } from '@supabase/supabase-js'
import type { Borne, Componente, Ligacao, Situacao } from './tipos.ts'

export interface Texto {
  id: number
  componente_id: number | null
  borne_id: number | null
  texto: string
  situacao: Situacao
}

export interface Referencia {
  id: number
  nivel: number
  tipo: 'desenho' | 'manual'
  documento: string
  pagina: string
  descricao: string
}

/** Fonte e observação de uma ligação. Só o administrador as lê; para os outros a lista vem vazia. */
export interface Nota {
  ligacao_id: number
  fonte: string
  nota: string
}

export interface Quadro {
  componentes: Componente[]
  bornes: Borne[]
  ligacoes: Ligacao[]
  textos: Texto[]
  referencias: Referencia[]
  notas: Nota[]
  /** Bornes com ligação ainda não liberada. */
  ocultos: Set<number>
}

// Linhas pedidas por vez. O servidor pode entregar menos (max rows do Supabase).
const PAGINA = 1000

type Faixa = (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>

async function lerPaginas<T>(nome: string, faixa: Faixa): Promise<T[]> {
  const todas: T[] = []
  // Uma página curta pode ser só o corte do servidor: avança pelo que chegou e só a página vazia encerra.
  for (let de = 0; ; ) {
    const { data, error } = await faixa(de, de + PAGINA - 1)
    if (error) throw error
    if (!Array.isArray(data)) throw new Error(`Leitura de ${nome} sem dados.`)
    if (!data.length) return todas
    todas.push(...(data as T[]))
    de += data.length
  }
}

/** Tudo ou nada: qualquer erro lança, porque um quadro parcial esconderia ramos ou o aviso de caminho incompleto. */
export async function lerQuadro(cliente: SupabaseClient): Promise<Quadro> {
  const ler = <T>(tabela: string, colunas: string, chave = 'id') =>
    lerPaginas<T>(tabela, (de, ate) => cliente.from(tabela).select(colunas).order(chave).range(de, ate))

  const lerOcultos = async () => {
    const nome = 'quadro_bornes_incompletos'
    // Sem .order(): a função devolve números, sem coluna "id", e ela mesma já ordena.
    const ids = await lerPaginas<unknown>(nome, (de, ate) => cliente.rpc(nome).range(de, ate))
    if (!ids.every((id): id is number => typeof id === 'number'))
      throw new Error(`Leitura de ${nome} em formato inesperado.`)
    return ids
  }

  // São requisições separadas e a aprovação pode mudar entre elas. Os ocultos são lidos antes e depois das
  // ligações: quem mudou de situação no meio fica com o aviso, em vez de sumir do caminho sem aviso.
  const ocultosAntes = await lerOcultos()
  const [componentes, bornes, ligacoes, textos, referencias, notas] = await Promise.all([
    ler<Componente>('quadro_componentes', 'id, codigo, nome, tipo_desenho, niveis, apelidos'),
    ler<Borne>('quadro_bornes', 'id, componente_id, marcacao, par, lado'),
    ler<Ligacao>(
      'quadro_ligacoes',
      'id, borne_a, borne_b, tipo, fechado_em, cor, secao_mm2, comprimento_cm, numero_lista, situacao, ' +
        'confirmada_por_nome, confirmada_em',
    ),
    ler<Texto>('quadro_textos', 'id, componente_id, borne_id, texto, situacao'),
    ler<Referencia>('quadro_referencias', 'id, nivel, tipo, documento, pagina, descricao'),
    ler<Nota>('quadro_ligacao_notas', 'ligacao_id, fonte, nota', 'ligacao_id'),
  ])
  const ocultos = new Set([...ocultosAntes, ...(await lerOcultos())])

  return { componentes, bornes, ligacoes, textos, referencias, notas, ocultos }
}

/** true só se o banco gravou. */
export async function mudarSituacao(
  cliente: SupabaseClient,
  tabela: 'quadro_ligacoes' | 'quadro_textos',
  id: number,
  campos: { situacao: Situacao; observacao_confirmacao?: string; foto_path?: string },
): Promise<boolean> {
  // Com RLS uma negação não é erro: só se a linha voltar a mudança foi aplicada.
  const { data, error } = await cliente.from(tabela).update(campos).eq('id', id).select('id')
  return !error && !!data?.length
}
