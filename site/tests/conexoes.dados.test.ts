// Leitura e gravação das conexões por obra. Todos os dados aqui são inventados (o repositório é público).
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from './vitest-minimo.ts'
import {
  criarObra, gravarLinha, lerHistorico, lerObra, listarObras, mudarEncerramento,
} from '../src/lib/conexoes/dados.ts'

type Resposta = { data: unknown; error: unknown }

/**
 * Cliente falso: cada consulta registra a própria cadeia de chamadas e, ao ser aguardada, pede a resposta a
 * `responder`. Um throw ali imita a rede caindo.
 */
function falso(responder: (tabela: string, cadeia: unknown[][]) => Resposta) {
  const consultas: unknown[][][] = []
  const from = (tabela: string) => {
    const cadeia: unknown[][] = [['from', tabela]]
    consultas.push(cadeia)
    const c: Record<string, unknown> = {
      then: (ok: (v: Resposta) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve().then(() => responder(tabela, cadeia)).then(ok, falha),
    }
    for (const metodo of ['select', 'insert', 'update', 'eq', 'order', 'range', 'maybeSingle'])
      c[metodo] = (...args: unknown[]) => {
        cadeia.push([metodo, ...args])
        return c
      }
    return c
  }
  const chamadasDe = (tabela: string, metodo: string) =>
    consultas.filter((c) => c[0][1] === tabela).flatMap((c) => c.filter((x) => x[0] === metodo).map((x) => x.slice(1)))
  return { cliente: { from } as unknown as SupabaseClient, consultas, chamadasDe }
}

/** Leitura em tabelas: pagina pelo range pedido; maybeSingle devolve a primeira linha ou null. */
function banco(
  dados: Record<string, unknown[]>,
  trocar: (tabela: string, de: number) => Resposta | undefined = () => undefined,
  maximo = 1000,
) {
  return falso((tabela, cadeia) => {
    const faixa = cadeia.find((c) => c[0] === 'range')
    const trocada = trocar(tabela, (faixa?.[1] as number) ?? 0)
    if (trocada) return trocada
    const linhas = dados[tabela] ?? []
    if (cadeia.some((c) => c[0] === 'maybeSingle')) return { data: linhas[0] ?? null, error: null }
    // Sem range o servidor cortaria a resposta sem avisar.
    if (!faixa) throw new Error(`${tabela} lida sem range`)
    const [, de, ate] = faixa as [string, number, number]
    return { data: linhas.slice(de, Math.min(ate + 1, de + maximo)), error: null }
  })
}

const falha = { data: null, error: { message: 'falhou' } }

describe('listarObras', () => {
  it('lê todas as páginas e entrega em ordem de nome', async () => {
    const obras = [{ id: 1, nome: 'Obra Teste C' }, { id: 2, nome: 'obra teste a' }, { id: 3, nome: 'Obra Teste B' }]
    const { cliente, chamadasDe } = banco({ conexoes_obras: obras }, undefined, 2)
    expect(await listarObras(cliente)).toEqual([obras[1], obras[2], obras[0]])
    expect(chamadasDe('conexoes_obras', 'range')).toEqual([[0, 999], [2, 1001], [3, 1002]])
    expect(chamadasDe('conexoes_obras', 'order')).toEqual([['id'], ['id'], ['id']])
  })

  it('pede os campos de encerramento e reabertura, só para leitura', async () => {
    const { cliente, chamadasDe } = banco({ conexoes_obras: [] })
    await listarObras(cliente)
    const colunas = String(chamadasDe('conexoes_obras', 'select')[0][0]).split(', ')
    for (const c of ['encerrada_em', 'encerrada_por_nome', 'reaberta_em', 'reaberta_por_nome']) {
      expect(colunas.includes(c)).toBe(true)
    }
  })

  it('erro rejeita', async () => {
    const { cliente } = banco({}, () => falha)
    await expect(listarObras(cliente)).rejects.toBeTruthy()
  })
})

const TABELAS_DA_OBRA = ['conexoes_obras', 'conexoes_modelos', 'conexoes_blocos', 'conexoes_obra_linhas']
const obra = { id: 5, modelo_id: 9, nome: 'Obra Teste' }
const modelo = { id: 9, titulo: 'AA', subtitulo: 'BB', rodape: '' }
const dadosDaObra = (linhas: unknown[] = [], blocos: unknown[] = []) => ({
  conexoes_obras: [obra], conexoes_modelos: [modelo], conexoes_blocos: blocos, conexoes_obra_linhas: linhas,
})

describe('lerObra', () => {
  it('lê a obra, o modelo dela, os blocos e só as linhas dela', async () => {
    const { cliente, chamadasDe } = banco(dadosDaObra([{ id: 1, bloco: 1, ordem: 1 }], [{ id: 2, numero: 1 }]))
    expect(await lerObra(cliente, 5)).toEqual({
      obra, modelo, blocos: [{ id: 2, numero: 1 }], linhas: [{ id: 1, bloco: 1, ordem: 1 }],
    })
    expect(chamadasDe('conexoes_obras', 'eq')).toEqual([['id', 5]])
    expect(chamadasDe('conexoes_modelos', 'eq')).toEqual([['id', 9]])
    expect(chamadasDe('conexoes_blocos', 'eq')).toEqual([['modelo_id', 9], ['modelo_id', 9]])
    expect(chamadasDe('conexoes_obra_linhas', 'eq')).toEqual([['obra_id', 5], ['obra_id', 5]])
  })

  it('ordena as linhas por bloco, ordem e id, e os blocos por número', async () => {
    const { cliente } = banco(dadosDaObra(
      [
        { id: 1, bloco: 2, ordem: 1 }, { id: 2, bloco: 1, ordem: 2 }, { id: 3, bloco: 1, ordem: 1 },
        // ordem repetida: desempata pelo id
        { id: 4, bloco: 1, ordem: 2 }, { id: 5, bloco: 1, ordem: 1 },
      ],
      [{ id: 1, numero: 2 }, { id: 2, numero: 1 }],
    ))
    const { linhas, blocos } = await lerObra(cliente, 5)
    expect(linhas.map((l) => l.id)).toEqual([3, 5, 2, 4, 1])
    expect(blocos.map((b) => b.numero)).toEqual([1, 2])
  })

  it('pagina as linhas, mesmo quando o servidor corta em menos', async () => {
    const linhas = Array.from({ length: 1200 }, (_, i) => ({ id: i + 1, bloco: 1, ordem: i + 1 }))
    const { cliente, chamadasDe } = banco(dadosDaObra(linhas), undefined, 500)
    expect((await lerObra(cliente, 5)).linhas).toEqual(linhas)
    expect(chamadasDe('conexoes_obra_linhas', 'range')).toEqual(
      [0, 500, 1000, 1200].map((i) => [i, i + 999]),
    )
  })

  it.each(TABELAS_DA_OBRA)('erro em qualquer tabela rejeita: %s', async (tabela: string) => {
    const { cliente } = banco(dadosDaObra(), (t) => (t === tabela ? falha : undefined))
    await expect(lerObra(cliente, 5)).rejects.toBeTruthy()
  })

  it('erro numa página do meio não deixa passar as anteriores', async () => {
    const linhas = Array.from({ length: 1500 }, (_, i) => ({ id: i + 1, bloco: 1, ordem: i + 1 }))
    const { cliente } = banco(dadosDaObra(linhas), (t, de) =>
      t === 'conexoes_obra_linhas' && de === 1000 ? falha : undefined)
    await expect(lerObra(cliente, 5)).rejects.toBeTruthy()
  })

  // com RLS, obra ou modelo que não se pode ler não é erro: vem vazio
  it('obra ou modelo que não voltou rejeita', async () => {
    for (const ausente of ['conexoes_obras', 'conexoes_modelos']) {
      const { cliente } = banco({ ...dadosDaObra(), [ausente]: [] })
      await expect(lerObra(cliente, 5)).rejects.toThrow(new RegExp(ausente))
    }
  })
})

describe('criarObra', () => {
  it('envia só nome e descrição e devolve o id da linha que voltou', async () => {
    const { cliente, consultas } = falso(() => ({ data: [{ id: 7 }], error: null }))
    expect(await criarObra(cliente, 'Obra Teste', 'inventada')).toEqual({ id: 7 })
    expect(consultas).toEqual([[
      ['from', 'conexoes_obras'], ['insert', { nome: 'Obra Teste', descricao: 'inventada' }], ['select', 'id'],
    ]])
  })

  it.each([
    ['nome_repetido', { code: '23505', message: 'duplicate key value' }],
    ['sem_modelo', { code: '23514', message: 'não há modelo de conexões carregado' }],
    // o mesmo código também é o do nome vazio
    ['falhou', { code: '23514', message: 'violates check constraint' }],
    ['falhou', { code: '42501', message: 'permission denied' }],
  ])('erro %s', async (erro: string, error: object) => {
    const { cliente } = falso(() => ({ data: null, error }))
    expect(await criarObra(cliente, 'Obra Teste', '')).toEqual({ erro })
  })

  it('sem linha de volta ou rede caindo: falhou', async () => {
    const vazio = falso(() => ({ data: [], error: null }))
    expect(await criarObra(vazio.cliente, 'Obra Teste', '')).toEqual({ erro: 'falhou' })
    const caiu = falso(() => { throw new Error('sem rede') })
    expect(await criarObra(caiu.cliente, 'Obra Teste', '')).toEqual({ erro: 'falhou' })
  })
})

describe('gravarLinha', () => {
  const salva = { id: 3, montado: true, obs: '', versao: 5 }
  const ehGravacao = (cadeia: unknown[][]) => cadeia.some((c) => c[0] === 'update')
  /** A gravação responde `gravacao`; a releitura, `releitura`. */
  const cenario = (gravacao: Resposta, releitura: Resposta) =>
    falso((_, cadeia) => (ehGravacao(cadeia) ? gravacao : releitura))
  const semLinha = { data: [], error: null }
  const comVersao = (versao: number) => ({ data: { versao }, error: null })

  it.each([[{ montado: true }], [{ obs: 'texto inventado' }]])(
    'grava só sobre a versão lida e devolve a linha que voltou: %s',
    async (campos: { montado: boolean } | { obs: string }) => {
      const { cliente, consultas } = falso(() => ({ data: [salva], error: null }))
      expect(await gravarLinha(cliente, 3, 4, campos)).toEqual({ tipo: 'salvo', linha: salva })
      expect(consultas).toHaveLength(1)
      expect(consultas[0].slice(0, 4)).toEqual([
        ['from', 'conexoes_obra_linhas'], ['update', campos], ['eq', 'id', 3], ['eq', 'versao', 4],
      ])
      // volta a linha inteira, com a versão nova
      expect(consultas[0][4][0]).toBe('select')
      for (const coluna of ['id', 'montado', 'obs', 'versao', 'retirada', 'antes'])
        expect(String(consultas[0][4][1]).split(', ').includes(coluna)).toBe(true)
    },
  )

  it('nada voltou e a linha está em outra versão: conflito', async () => {
    const { cliente, consultas } = cenario(semLinha, comVersao(6))
    expect(await gravarLinha(cliente, 3, 4, { obs: 'x' })).toEqual({ tipo: 'conflito' })
    expect(consultas[1]).toEqual([
      ['from', 'conexoes_obra_linhas'], ['select', 'versao'], ['eq', 'id', 3], ['maybeSingle'],
    ])
    // não tenta gravar de novo por cima
    expect(consultas).toHaveLength(2)
  })

  it('nada voltou e a versão é a mesma (negação silenciosa): falhou', async () => {
    const { cliente } = cenario(semLinha, comVersao(4))
    expect(await gravarLinha(cliente, 3, 4, { montado: true })).toEqual({ tipo: 'falhou' })
  })

  it('o banco recusou (obra encerrada) sem a versão mudar: falhou', async () => {
    const { cliente } = cenario({ data: null, error: { code: '23514', message: 'obra encerrada' } }, comVersao(4))
    expect(await gravarLinha(cliente, 3, 4, { montado: true })).toEqual({ tipo: 'falhou' })
  })

  it('releitura que falha ou não acha a linha: falhou, nunca salvo nem conflito', async () => {
    for (const releitura of [falha, { data: null, error: null }]) {
      const { cliente } = cenario(semLinha, releitura)
      expect(await gravarLinha(cliente, 3, 4, { montado: false })).toEqual({ tipo: 'falhou' })
    }
  })

  it('rede caindo não lança: falhou', async () => {
    const { cliente } = falso(() => { throw new Error('sem rede') })
    expect(await gravarLinha(cliente, 3, 4, { obs: 'x' })).toEqual({ tipo: 'falhou' })
  })
})

describe('mudarEncerramento', () => {
  it('true só se a linha voltou', async () => {
    const { cliente, consultas } = falso(() => ({ data: [{ id: 5 }], error: null }))
    expect(await mudarEncerramento(cliente, 5, true)).toBe(true)
    expect(consultas).toEqual([[
      ['from', 'conexoes_obras'], ['update', { encerrada: true }], ['eq', 'id', 5], ['select', 'id'],
    ]])
  })

  it('negação silenciosa, erro ou rede caindo: false', async () => {
    for (const resposta of [{ data: [], error: null }, falha]) {
      expect(await mudarEncerramento(falso(() => resposta).cliente, 5, false)).toBe(false)
    }
    const caiu = falso(() => { throw new Error('sem rede') })
    expect(await mudarEncerramento(caiu.cliente, 5, true)).toBe(false)
  })
})

describe('lerHistorico', () => {
  it('lê só o da linha, do mais antigo ao mais novo, em páginas', async () => {
    const eventos = [{ id: 1 }, { id: 2 }, { id: 3 }]
    const { cliente, chamadasDe } = banco({ conexoes_historico: eventos }, undefined, 2)
    expect(await lerHistorico(cliente, 11)).toEqual(eventos)
    expect(chamadasDe('conexoes_historico', 'eq')).toEqual([['linha_id', 11], ['linha_id', 11], ['linha_id', 11]])
    expect(chamadasDe('conexoes_historico', 'order')).toEqual([['id'], ['id'], ['id']])
  })

  it('erro rejeita em vez de parecer sem histórico', async () => {
    const { cliente } = banco({}, () => falha)
    await expect(lerHistorico(cliente, 11)).rejects.toBeTruthy()
  })
})
