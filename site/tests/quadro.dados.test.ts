// Leitura e aprovação das telas do quadro. Todos os dados aqui são inventados (o repositório é público).
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from './vitest-minimo.ts'
import { lerQuadro, mudarSituacao } from '../src/lib/quadro/dados.ts'

type Resposta = { data: unknown; error: unknown }

const TABELAS = [
  'quadro_componentes',
  'quadro_bornes',
  'quadro_ligacoes',
  'quadro_textos',
  'quadro_referencias',
  'quadro_ligacao_notas',
]
const RPC = 'quadro_bornes_incompletos'

const linhas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }))

/**
 * Cliente falso: cada consulta registra as chamadas e responde com a fatia pedida em range.
 * `responder` troca a resposta de uma página; devolver undefined mantém a fatia normal.
 * `maximo` imita o "max rows" do servidor, que corta a resposta sem avisar.
 */
function falso(
  dados: Record<string, unknown[]> = {},
  responder: (nome: string, de: number) => Resposta | undefined = () => undefined,
  maximo = 1000,
) {
  const chamadas: unknown[][] = []
  const consulta = (nome: string) => {
    let faixa: [number, number] | undefined
    const c: Record<string, unknown> = {
      then: (ok: (v: Resposta) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve()
          .then(() => {
            // Sem range o servidor cortaria a resposta sem avisar.
            if (!faixa) throw new Error(`${nome} lida sem range`)
            const [de, ate] = faixa
            const fatia = (dados[nome] ?? []).slice(de, Math.min(ate + 1, de + maximo))
            return responder(nome, de) ?? { data: fatia, error: null }
          })
          .then(ok, falha),
    }
    for (const metodo of ['select', 'order', 'range'])
      c[metodo] = (...args: unknown[]) => {
        chamadas.push([nome, metodo, ...args])
        if (metodo === 'range') faixa = args as [number, number]
        return c
      }
    return c
  }
  const cliente = { from: consulta, rpc: consulta }
  const de = (nome: string, metodo: string) =>
    chamadas.filter((c) => c[0] === nome && c[1] === metodo).map((c) => c.slice(2))
  return { cliente: cliente as unknown as SupabaseClient, de }
}

describe('lerQuadro', () => {
  it('lê todas as páginas', async () => {
    const { cliente, de } = falso({ quadro_ligacoes: linhas(2500) })
    const quadro = await lerQuadro(cliente)
    expect(quadro.ligacoes).toEqual(linhas(2500))
    // Só a página vazia encerra; a seguinte começa depois do que de fato chegou.
    expect(de('quadro_ligacoes', 'range')).toEqual([[0, 999], [1000, 1999], [2000, 2999], [2500, 3499]])
    expect(de('quadro_ligacoes', 'order')).toEqual([['id'], ['id'], ['id'], ['id']])
  })

  it('servidor que corta em menos de 1000 linhas não encurta a leitura', async () => {
    const ids = linhas(2500).map((l) => l.id)
    const dados = { ...Object.fromEntries(TABELAS.map((t) => [t, linhas(2500)])), [RPC]: ids }
    const { cliente, de } = falso(dados, undefined, 500)
    const quadro = await lerQuadro(cliente)
    for (const campo of ['componentes', 'bornes', 'ligacoes', 'textos', 'referencias', 'notas'] as const)
      expect(quadro[campo]).toEqual(linhas(2500))
    expect(quadro.ocultos).toEqual(new Set(ids))
    const inicios = [0, 500, 1000, 1500, 2000, 2500]
    expect(de('quadro_ligacoes', 'range')).toEqual(inicios.map((i) => [i, i + 999]))
    // A função é lida duas vezes, antes e depois das tabelas.
    expect(de(RPC, 'range')).toEqual([...inicios, ...inicios].map((i) => [i, i + 999]))
  })

  it('múltiplo exato da página termina na página vazia', async () => {
    const { cliente, de } = falso({ quadro_bornes: linhas(1000) })
    expect((await lerQuadro(cliente)).bornes).toHaveLength(1000)
    expect(de('quadro_bornes', 'range')).toEqual([[0, 999], [1000, 1999]])
  })

  it('entrega cada tabela no seu campo, com as notas ordenadas pela chave delas', async () => {
    const nota = { ligacao_id: 7, fonte: 'Fonte inventada', nota: '' }
    const { cliente, de } = falso({
      quadro_componentes: [{ id: 1 }],
      quadro_bornes: [{ id: 2 }],
      quadro_ligacoes: [{ id: 3 }],
      quadro_textos: [{ id: 4 }],
      quadro_referencias: [{ id: 5 }],
      quadro_ligacao_notas: [nota],
      [RPC]: [8, 9],
    })
    expect(await lerQuadro(cliente)).toEqual({
      componentes: [{ id: 1 }],
      bornes: [{ id: 2 }],
      ligacoes: [{ id: 3 }],
      textos: [{ id: 4 }],
      referencias: [{ id: 5 }],
      notas: [nota],
      ocultos: new Set([8, 9]),
    })
    expect(de('quadro_ligacao_notas', 'order')).toEqual([['ligacao_id'], ['ligacao_id']])
  })

  it('pagina os ramos ocultos sem pedir ordem: a função devolve números, já ordenados', async () => {
    const ids = linhas(1500).map((l) => l.id)
    const { cliente, de } = falso({ [RPC]: ids })
    expect((await lerQuadro(cliente)).ocultos).toEqual(new Set(ids))
    expect(de(RPC, 'range')).toContainEqual([1000, 1999])
    expect(de(RPC, 'order')).toEqual([])
  })

  it('ligação confirmada durante a leitura continua avisada como caminho incompleto', async () => {
    // Estava oculta quando as ligações foram lidas e já não está quando a leitura termina, e o inverso.
    for (const oculta of ['antes', 'depois']) {
      let ligacoesLidas = false
      const { cliente } = falso({}, (nome, de) => {
        if (nome === 'quadro_ligacoes') ligacoesLidas = true
        if (nome !== RPC || de > 0) return undefined
        return { data: ligacoesLidas === (oculta === 'depois') ? [42] : [], error: null }
      })
      expect((await lerQuadro(cliente)).ocultos).toEqual(new Set([42]))
    }
  })

  it('falha nos ramos ocultos derruba a leitura', async () => {
    const { cliente } = falso({}, (nome) =>
      nome === RPC ? { data: null, error: { message: 'falhou' } } : undefined)
    await expect(lerQuadro(cliente)).rejects.toBeTruthy()
  })

  it('falha só na releitura dos ramos ocultos também derruba a leitura', async () => {
    let vezes = 0
    const { cliente } = falso({}, (nome) =>
      nome === RPC && ++vezes === 2 ? { data: null, error: { message: 'falhou' } } : undefined)
    await expect(lerQuadro(cliente)).rejects.toBeTruthy()
  })

  it.each(TABELAS)('falha em qualquer tabela derruba a leitura: %s', async (tabela: string) => {
    const { cliente } = falso({}, (nome) =>
      nome === tabela ? { data: null, error: { message: 'falhou' } } : undefined)
    await expect(lerQuadro(cliente)).rejects.toBeTruthy()
  })

  it('falha numa página do meio não deixa passar as anteriores', async () => {
    const { cliente } = falso({ quadro_ligacoes: linhas(2500) }, (nome, de) =>
      nome === 'quadro_ligacoes' && de === 1000 ? { data: null, error: { message: 'falhou' } } : undefined)
    await expect(lerQuadro(cliente)).rejects.toBeTruthy()
  })

  it('resposta sem dados e sem erro não vira lista vazia', async () => {
    const { cliente } = falso({}, (nome) =>
      nome === 'quadro_ligacoes' ? { data: null, error: null } : undefined)
    await expect(lerQuadro(cliente)).rejects.toThrow(/quadro_ligacoes/)
  })

  it('ramos ocultos em formato inesperado derrubam a leitura em vez de sumir com o aviso', async () => {
    const { cliente } = falso({ [RPC]: [{ [RPC]: 42 }] })
    await expect(lerQuadro(cliente)).rejects.toThrow(/quadro_bornes_incompletos/)
  })
})

describe('mudarSituacao', () => {
  function gravacao(resposta: Resposta) {
    const chamadas: unknown[][] = []
    const consulta: Record<string, unknown> = {
      then: (ok: (v: Resposta) => unknown) => Promise.resolve(resposta).then(ok),
    }
    for (const metodo of ['update', 'eq', 'select'])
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

  it('aplicada quando a linha volta', async () => {
    const { cliente, chamadas } = gravacao({ data: [{ id: 3 }], error: null })
    const campos = { situacao: 'confirmada' as const, observacao_confirmacao: 'conferido na bancada' }
    expect(await mudarSituacao(cliente, 'quadro_ligacoes', 3, campos)).toBe(true)
    expect(chamadas).toEqual([['from', 'quadro_ligacoes'], ['update', campos], ['eq', 'id', 3], ['select', 'id']])
  })

  it('negação silenciosa conta como não aplicada', async () => {
    const { cliente } = gravacao({ data: [], error: null })
    expect(await mudarSituacao(cliente, 'quadro_textos', 3, { situacao: 'confirmada' })).toBe(false)
  })

  it('com erro, não conta como aplicada', async () => {
    const { cliente } = gravacao({ data: null, error: { message: 'falhou' } })
    expect(await mudarSituacao(cliente, 'quadro_ligacoes', 3, { situacao: 'arquivada' })).toBe(false)
  })
})
