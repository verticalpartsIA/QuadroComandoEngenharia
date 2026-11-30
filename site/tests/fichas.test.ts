import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from './vitest-minimo.ts'
import { aprovarFichas, buscarPorCodigo, erroDeOrigem } from '../src/lib/fichas.ts'

/** Cliente falso: registra as chamadas da consulta e devolve a resposta informada. */
function falso(resposta: { data: unknown; error: unknown }) {
  const chamadas: unknown[][] = []
  const consulta: Record<string, unknown> = {
    then: (ok: (v: unknown) => unknown) => Promise.resolve(resposta).then(ok),
  }
  for (const metodo of ['select', 'update', 'eq', 'in', 'order'])
    consulta[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, ...args])
      return consulta
    }
  const cliente = {
    from: (tabela: string) => {
      chamadas.push(['from', tabela])
      return consulta
    },
  }
  return { cliente: cliente as unknown as SupabaseClient, chamadas }
}

describe('aprovarFichas', () => {
  it('informa o que não foi aprovado quando o banco aceita só parte', async () => {
    const { cliente, chamadas } = falso({ data: [{ id: 1 }], error: null })
    expect(await aprovarFichas(cliente, [1, 2])).toEqual({ aprovadas: [1], falharam: [2] })
    expect(chamadas).toContainEqual(['update', { status: 'aprovada' }])
    expect(chamadas).toContainEqual(['in', 'id', [1, 2]])
    expect(chamadas).toContainEqual(['eq', 'status', 'rascunho'])
  })

  it('com erro, nada conta como aprovado', async () => {
    const { cliente } = falso({ data: null, error: { message: 'falhou' } })
    expect(await aprovarFichas(cliente, [1, 2])).toEqual({ aprovadas: [], falharam: [1, 2] })
  })

  it('lista vazia não chama o banco', async () => {
    const { cliente, chamadas } = falso({ data: [], error: null })
    expect(await aprovarFichas(cliente, [])).toEqual({ aprovadas: [], falharam: [] })
    expect(chamadas).toEqual([])
  })
})

describe('buscarPorCodigo', () => {
  it('pede só fichas aprovadas com o código citado', async () => {
    const { cliente, chamadas } = falso({ data: [], error: null })
    await buscarPorCodigo(cliente, 'estou com o erro 39')
    expect(chamadas).toContainEqual(['from', 'fichas'])
    expect(chamadas).toContainEqual(['eq', 'status', 'aprovada'])
    expect(chamadas).toContainEqual(['in', 'codigo', ['Err39']])
  })

  it('rascunho devolvido pela consulta não vira resposta', async () => {
    const rascunho = { id: 1, codigo: 'Err39', equipamento: 'E', titulo: 'T', resposta: 'R', status: 'rascunho' }
    const { cliente } = falso({ data: [rascunho], error: null })
    expect(await buscarPorCodigo(cliente, 'erro 39')).toEqual({ tipo: 'nao_encontrado', codigos: ['Err39'] })
  })

  it('sem código não consulta o banco', async () => {
    const { cliente, chamadas } = falso({ data: [], error: null })
    expect(await buscarPorCodigo(cliente, 'o quadro não sobe')).toEqual({ tipo: 'sem_codigo' })
    expect(chamadas).toEqual([])
  })

  it('erro da consulta é lançado', async () => {
    const { cliente } = falso({ data: null, error: { message: 'falhou' } })
    await expect(buscarPorCodigo(cliente, 'erro 39')).rejects.toBeTruthy()
  })
})

describe('erroDeOrigem', () => {
  const vazia = { arquivo: ' ', pagina: '', nota: '' }

  it('não deixa apagar uma origem já gravada: o banco a manteria', async () =>
    expect(erroDeOrigem(true, vazia)).toBe('A origem já gravada não pode ser apagada. Informe o arquivo correto.'))

  it('ficha sem origem pode continuar sem', async () => expect(erroDeOrigem(false, vazia)).toBeNull())

  it('página sem arquivo é recusada', async () =>
    expect(erroDeOrigem(false, { ...vazia, pagina: '3' })).toBe('Para guardar página ou nota, informe o arquivo.'))

  it('com arquivo, aceita limpar página e nota', async () =>
    expect(erroDeOrigem(true, { ...vazia, arquivo: 'teste.pdf' })).toBeNull())
})
