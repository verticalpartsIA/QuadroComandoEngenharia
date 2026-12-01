// Leitura e aprovação das telas do quadro. Todos os dados aqui são inventados (o repositório é público).
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from './vitest-minimo.ts'
import {
  FOTO_MAXIMO, enviarFoto, lerQuadro, ligacaoComoVista, mudarSituacao, salvarLigacao, salvarNota, salvarTexto, vistoDaLigacao, vistoDoTexto,
  criarRecorte, trocarImagemDoRecorte, mudarComponenteDoRecorte, salvarPontoRecorte, publicarRecorte, tirarDoAr,
  type Texto,
  urlDaPeca,
} from '../src/lib/quadro/dados.ts'
import type { Ligacao } from '../src/lib/quadro/tipos.ts'

type Resposta = { data: unknown; error: unknown }

const TABELAS = [
  'quadro_componentes',
  'quadro_bornes',
  'quadro_ligacoes',
  'quadro_textos',
  'quadro_referencias',
  'quadro_ligacao_notas',
  'quadro_pecas',
  'quadro_pontos',
  'quadro_recortes',
  'quadro_recorte_componentes',
  'quadro_recorte_pontos',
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
    const notas = ids.map((n) => ({ ligacao_id: n }))
    const dados = { ...Object.fromEntries(TABELAS.map((t) => [t, linhas(2500)])), quadro_ligacao_notas: notas, [RPC]: ids }
    const { cliente, de } = falso(dados, undefined, 500)
    const quadro = await lerQuadro(cliente)
    for (const campo of ['componentes', 'bornes', 'ligacoes', 'textos', 'referencias'] as const)
      expect(quadro[campo]).toEqual(linhas(2500))
    expect(quadro.notas).toEqual(notas)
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
      quadro_pecas: [{ id: 6 }],
      quadro_pontos: [{ id: 7 }],
      quadro_recortes: [{ id: 10 }],
      quadro_recorte_componentes: [{ id: 11, recorte_id: 10, componente_id: 1 }],
      quadro_recorte_pontos: [{ id: 12 }],
      [RPC]: [8, 9],
    })
    expect(await lerQuadro(cliente)).toEqual({
      componentes: [{ id: 1 }],
      bornes: [{ id: 2 }],
      ligacoes: [{ id: 3 }],
      textos: [{ id: 4 }],
      referencias: [{ id: 5 }],
      notas: [nota],
      pecas: [{ id: 6 }],
      pontos: [{ id: 7 }],
      recortes: [{ id: 10, componentes: [1] }],
      pontosRecorte: [{ id: 12 }],
      ocultos: new Set([8, 9]),
    })
    expect(de('quadro_ligacao_notas', 'order')).toEqual([['ligacao_id'], ['ligacao_id']])
  })

  it('junta a cada recorte os componentes dele; recorte sem componente vem com a lista vazia', async () => {
    const { cliente } = falso({
      quadro_recortes: [{ id: 1 }, { id: 2 }, { id: 3 }],
      quadro_recorte_componentes: [
        { id: 1, recorte_id: 2, componente_id: 7 },
        { id: 2, recorte_id: 1, componente_id: 5 },
        { id: 3, recorte_id: 2, componente_id: 6 },
      ],
    })
    expect((await lerQuadro(cliente)).recortes).toEqual([
      { id: 1, componentes: [5] }, { id: 2, componentes: [7, 6] }, { id: 3, componentes: [] },
    ])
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

  // Servidor que ignora o range devolve sempre o começo: sem a checagem da chave a leitura nunca acabaria.
  it.each([...TABELAS, RPC])('servidor que ignora o range dá erro, não laço sem fim: %s', async (nome: string) => {
    const chave = nome === 'quadro_ligacao_notas' ? 'ligacao_id' : 'id'
    const dados = nome === RPC ? [1, 2, 3] : [1, 2, 3].map((n) => ({ [chave]: n }))
    let pedidos = 0
    const { cliente } = falso({}, (n) => {
      if (n !== nome) return undefined
      if (++pedidos > 5) throw new Error('laço sem fim')
      return { data: dados, error: null }
    })
    await expect(lerQuadro(cliente)).rejects.toThrow(new RegExp(nome))
    expect(pedidos).toBe(2)
  })

  it('página seguinte que volta para trás ou repete a última chave dá erro', async () => {
    for (const segunda of [[{ id: 3 }, { id: 4 }], [{ id: 2 }], [{ id: 1 }]]) {
      const { cliente } = falso({}, (nome, de) => {
        if (nome !== 'quadro_ligacoes') return undefined
        return { data: de === 0 ? [{ id: 1 }, { id: 3 }] : de === 2 ? segunda : [], error: null }
      })
      await expect(lerQuadro(cliente)).rejects.toThrow(/quadro_ligacoes/)
    }
  })

  it('chave repetida, fora de ordem ou ausente dentro da página dá erro', async () => {
    for (const pagina of [[{ id: 1 }, { id: 1 }], [{ id: 2 }, { id: 1 }], [{ id: 1 }, { nome: 'x' }], [{ id: '1' }]]) {
      const { cliente } = falso({ quadro_bornes: pagina })
      await expect(lerQuadro(cliente)).rejects.toThrow(/quadro_bornes/)
    }
    const { cliente } = falso({ [RPC]: [5, 5] })
    await expect(lerQuadro(cliente)).rejects.toThrow(/quadro_bornes_incompletos/)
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

  it('só grava se a linha ainda estiver como o administrador a viu', async () => {
    const { cliente, chamadas } = gravador({ data: [{ id: 3 }], error: null })
    const campos = { situacao: 'confirmada' as const, observacao_confirmacao: '', foto_path: null }
    expect(await mudarSituacao(cliente, 'quadro_ligacoes', 3, campos, vistoDaLigacao(ligacaoVista))).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_ligacoes'], ['update', campos], ['eq', 'id', 3], ...filtrosDaLigacaoVista, ['select', 'id'],
    ])
  })
})

/** Ligação inventada, como chegou do banco. */
const ligacaoVista: Ligacao = {
  id: 3, borne_a: 11, borne_b: 12, tipo: 'contato', fechado_em: ['viagem', 'parado'], cor: null, secao_mm2: 1.5,
  comprimento_cm: null, numero_lista: 4, situacao: 'a_conferir', confirmada_por_nome: null, confirmada_em: null,
}
// null pede "is"; a lista vai como literal de array do Postgres, na ordem em que chegou.
const filtrosDaLigacaoVista = [
  ['eq', 'borne_a', 11], ['eq', 'borne_b', 12], ['eq', 'tipo', 'contato'], ['eq', 'fechado_em', '{"viagem","parado"}'],
  ['is', 'cor', null], ['eq', 'secao_mm2', 1.5], ['is', 'comprimento_cm', null], ['eq', 'numero_lista', 4],
  ['eq', 'situacao', 'a_conferir'],
]

/** Cliente falso de gravação: registra a cadeia de chamadas e responde no fim. */
function gravador(resposta: Resposta, upload: Resposta = { data: { path: 'x' }, error: null }) {
  const chamadas: unknown[][] = []
  const consulta: Record<string, unknown> = {
    then: (ok: (v: Resposta) => unknown) => Promise.resolve(resposta).then(ok),
  }
  for (const metodo of ['insert', 'update', 'upsert', 'delete', 'eq', 'is', 'select'])
    consulta[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, ...args])
      return consulta
    }
  const cliente = {
    from: (tabela: string) => {
      chamadas.push(['from', tabela])
      return consulta
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (...args: unknown[]) => {
          chamadas.push(['upload', bucket, ...args])
          return upload
        },
      }),
    },
  }
  return { cliente: cliente as unknown as SupabaseClient, chamadas }
}

describe('vistos', () => {
  it('a ligação vista leva o conteúdo e a situação, sem quem confirmou', () => {
    expect(vistoDaLigacao(ligacaoVista)).toEqual({
      borne_a: 11, borne_b: 12, tipo: 'contato', fechado_em: ['viagem', 'parado'], cor: null, secao_mm2: 1.5,
      comprimento_cm: null, numero_lista: 4, situacao: 'a_conferir',
    })
  })

  it('o texto visto leva o alvo, o texto e a situação', () => {
    const texto: Texto = { id: 5, componente_id: 2, borne_id: null, texto: 'Faz algo', situacao: 'em_conflito' }
    expect(vistoDoTexto(texto)).toEqual({ componente_id: 2, borne_id: null, texto: 'Faz algo', situacao: 'em_conflito' })
  })
})

describe('salvarLigacao', () => {
  const campos = { borne_a: 11, borne_b: 12, tipo: 'fio' as const, fechado_em: [], cor: 'azul', secao_mm2: 1.5,
    comprimento_cm: 30, numero_lista: 7 }

  it('cria e devolve o id da linha que voltou', async () => {
    const { cliente, chamadas } = gravador({ data: [{ id: 9 }], error: null })
    expect(await salvarLigacao(cliente, null, campos)).toBe(9)
    expect(chamadas).toEqual([['from', 'quadro_ligacoes'], ['insert', campos], ['select', 'id']])
  })

  it('altera só a linha como foi vista', async () => {
    const { cliente, chamadas } = gravador({ data: [{ id: 3 }], error: null })
    expect(await salvarLigacao(cliente, 3, campos, vistoDaLigacao(ligacaoVista))).toBe(3)
    expect(chamadas).toEqual([
      ['from', 'quadro_ligacoes'], ['update', campos], ['eq', 'id', 3], ...filtrosDaLigacaoVista, ['select', 'id'],
    ])
  })

  it('negação, linha mudada ou erro: null', async () => {
    for (const resposta of [{ data: [], error: null }, { data: null, error: { message: 'falhou' } }]) {
      expect(await salvarLigacao(gravador(resposta).cliente, 3, campos)).toBeNull()
      expect(await salvarLigacao(gravador(resposta).cliente, null, campos)).toBeNull()
    }
  })
})

describe('salvarTexto', () => {
  it('cria; altera só como foi visto; true só se a linha voltar', async () => {
    const novo = gravador({ data: [{ id: 5 }], error: null })
    expect(await salvarTexto(novo.cliente, null, { borne_id: 11, texto: 'Faz algo' })).toBe(true)
    expect(novo.chamadas).toEqual([
      ['from', 'quadro_textos'], ['insert', { borne_id: 11, texto: 'Faz algo' }], ['select', 'id'],
    ])

    const visto = { id: 5, componente_id: null, borne_id: 11, texto: 'Faz algo', situacao: 'confirmada' as const }
    const alterado = gravador({ data: [{ id: 5 }], error: null })
    expect(await salvarTexto(alterado.cliente, 5, { texto: 'Faz outra coisa' }, vistoDoTexto(visto))).toBe(true)
    expect(alterado.chamadas).toEqual([
      ['from', 'quadro_textos'], ['update', { texto: 'Faz outra coisa' }], ['eq', 'id', 5],
      ['is', 'componente_id', null], ['eq', 'borne_id', 11], ['eq', 'texto', 'Faz algo'], ['eq', 'situacao', 'confirmada'],
      ['select', 'id'],
    ])

    expect(await salvarTexto(gravador({ data: [], error: null }).cliente, 5, { texto: 'x' })).toBe(false)
    expect(await salvarTexto(gravador({ data: null, error: { message: 'falhou' } }).cliente, null, { texto: 'x' }))
      .toBe(false)
  })
})

describe('salvarNota', () => {
  const campos = { fonte: 'Fonte inventada', nota: 'nova' }

  it('sem nota lida antes, só cria: se outra pessoa já criou, não sobrescreve', async () => {
    const { cliente, chamadas } = gravador({ data: [{ ligacao_id: 9 }], error: null })
    expect(await salvarNota(cliente, 9, campos, null)).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_ligacao_notas'], ['insert', { ligacao_id: 9, ...campos }], ['select', 'ligacao_id'],
    ])
    const duplicada = gravador({ data: null, error: { message: 'duplicate key' } })
    expect(await salvarNota(duplicada.cliente, 9, campos, null)).toBe(false)
  })

  it('com nota lida antes, só altera se ela continuar como foi lida', async () => {
    const { cliente, chamadas } = gravador({ data: [{ ligacao_id: 9 }], error: null })
    expect(await salvarNota(cliente, 9, campos, { fonte: 'Fonte antiga', nota: '' })).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_ligacao_notas'], ['update', campos], ['eq', 'ligacao_id', 9],
      ['eq', 'fonte', 'Fonte antiga'], ['eq', 'nota', ''], ['select', 'ligacao_id'],
    ])
    const mudada = gravador({ data: [], error: null })
    expect(await salvarNota(mudada.cliente, 9, campos, { fonte: 'Fonte antiga', nota: '' })).toBe(false)
  })
})

describe('ligacaoComoVista', () => {
  it('true só se a linha ainda está como foi vista', async () => {
    const { cliente, chamadas } = gravador({ data: [{ id: 3 }], error: null })
    expect(await ligacaoComoVista(cliente, 3, vistoDaLigacao(ligacaoVista))).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_ligacoes'], ['select', 'id'], ['eq', 'id', 3], ...filtrosDaLigacaoVista,
    ])
    for (const resposta of [{ data: [], error: null }, { data: null, error: { message: 'falhou' } }]) {
      expect(await ligacaoComoVista(gravador(resposta).cliente, 3, vistoDaLigacao(ligacaoVista))).toBe(false)
    }
  })
})

describe('enviarFoto', () => {
  const foto = (tipo: string, tamanho = 10) => new Blob([new Uint8Array(tamanho)], { type: tipo })

  it('envia ao bucket privado com nome novo, sem sobrescrever, e devolve o caminho', async () => {
    const { cliente, chamadas } = gravador({ data: null, error: null }, { data: { path: 'qualquer' }, error: null })
    const caminho = await enviarFoto(cliente, 7, foto('image/jpeg'))
    expect(typeof caminho).toBe('string')
    expect(/^ligacoes\/7\/[\w-]+\.jpg$/.test(caminho!)).toBe(true)
    expect(chamadas).toHaveLength(1)
    const [acao, bucket, nome, , opcoes] = chamadas[0]
    expect([acao, bucket, nome, opcoes]).toEqual(['upload', 'quadro-fotos', caminho, { upsert: false, contentType: 'image/jpeg' }])

    // dois envios da mesma ligação não usam o mesmo nome
    expect(await enviarFoto(cliente, 7, foto('image/jpeg')) === caminho).toBe(false)
  })

  it('falha no envio, tipo que não é foto ou arquivo grande demais: null', async () => {
    const falhou = gravador({ data: null, error: null }, { data: null, error: { message: 'falhou' } })
    expect(await enviarFoto(falhou.cliente, 7, foto('image/png'))).toBeNull()

    for (const arquivo of [foto('application/pdf'), foto('image/jpeg', FOTO_MAXIMO + 1)]) {
      const { cliente, chamadas } = gravador({ data: null, error: null })
      expect(await enviarFoto(cliente, 7, arquivo)).toBeNull()
      expect(chamadas).toEqual([])
    }
  })
})

const voltouUma = { data: [{ id: 4 }], error: null }
// negação silenciosa do RLS e erro do banco
const semLinha = [{ data: [], error: null }, { data: null, error: { message: 'falhou' } }]
const imagem = (tipo: string, tamanho = 10) => new Blob([new Uint8Array(tamanho)], { type: tipo })
const medida = { largura: 800, altura: 600 }
const NOME_NOVO = /^recortes\/[\w-]+\.png$/

describe('criarRecorte', () => {
  const campos = { nivel: 3, titulo: 'Recorte AA', folha: 'BB' }

  it('envia a imagem com nome novo ao bucket das peças, grava a linha e devolve o id', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    const arquivo = imagem('image/png')
    expect(await criarRecorte(cliente, campos, arquivo, medida)).toBe(4)
    const caminho = chamadas[0][2] as string
    expect(NOME_NOVO.test(caminho)).toBe(true)
    expect(chamadas).toEqual([
      ['upload', 'quadro-pecas', caminho, arquivo, { upsert: false, contentType: 'image/png' }],
      ['from', 'quadro_recortes'], ['insert', { ...campos, arquivo: caminho, ...medida }], ['select', 'id'],
    ])
  })

  it('tipo não aceito ou arquivo grande demais: null, sem enviar nada', async () => {
    for (const arquivo of [imagem('application/pdf'), imagem('image/heic'), imagem('image/png', FOTO_MAXIMO + 1)]) {
      const { cliente, chamadas } = gravador(voltouUma)
      expect(await criarRecorte(cliente, campos, arquivo, medida)).toBeNull()
      expect(chamadas).toEqual([])
    }
  })

  it('envio que falha não grava linha', async () => {
    const { cliente, chamadas } = gravador(voltouUma, { data: null, error: { message: 'falhou' } })
    expect(await criarRecorte(cliente, campos, imagem('image/png'), medida)).toBeNull()
    expect(chamadas.map((c) => c[0])).toEqual(['upload'])
  })

  it('nenhuma linha volta: null', async () => {
    for (const resposta of semLinha)
      expect(await criarRecorte(gravador(resposta).cliente, campos, imagem('image/png'), medida)).toBeNull()
  })
})

describe('trocarImagemDoRecorte', () => {
  it('envia com nome novo e troca arquivo e tamanho só daquele recorte', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    expect(await trocarImagemDoRecorte(cliente, 4, imagem('image/png'), medida)).toBe(true)
    const caminho = chamadas[0][2] as string
    expect(NOME_NOVO.test(caminho)).toBe(true)
    expect(chamadas.slice(1)).toEqual([
      ['from', 'quadro_recortes'], ['update', { arquivo: caminho, ...medida }], ['eq', 'id', 4], ['select', 'id'],
    ])
  })

  it('tipo não aceito: nada é enviado; envio que falha não grava', async () => {
    const recusado = gravador(voltouUma)
    expect(await trocarImagemDoRecorte(recusado.cliente, 4, imagem('application/pdf'), medida)).toBe(false)
    expect(recusado.chamadas).toEqual([])
    const falhou = gravador(voltouUma, { data: null, error: { message: 'falhou' } })
    expect(await trocarImagemDoRecorte(falhou.cliente, 4, imagem('image/png'), medida)).toBe(false)
    expect(falhou.chamadas.map((c) => c[0])).toEqual(['upload'])
  })

  it('nenhuma linha volta: false', async () => {
    for (const resposta of semLinha)
      expect(await trocarImagemDoRecorte(gravador(resposta).cliente, 4, imagem('image/png'), medida)).toBe(false)
  })
})

describe('mudarComponenteDoRecorte', () => {
  it('incluir cria a linha', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    expect(await mudarComponenteDoRecorte(cliente, 4, 7, true)).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_recorte_componentes'], ['insert', { recorte_id: 4, componente_id: 7 }], ['select', 'id'],
    ])
  })

  it('retirar apaga só aquele componente daquele recorte', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    expect(await mudarComponenteDoRecorte(cliente, 4, 7, false)).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_recorte_componentes'], ['delete'], ['eq', 'recorte_id', 4], ['eq', 'componente_id', 7],
      ['select', 'id'],
    ])
  })

  it('nenhuma linha volta: false, ao incluir e ao retirar', async () => {
    for (const resposta of semLinha)
      for (const incluir of [true, false])
        expect(await mudarComponenteDoRecorte(gravador(resposta).cliente, 4, 7, incluir)).toBe(false)
  })
})

describe('salvarPontoRecorte', () => {
  const ponto = { recorte_id: 4, borne_id: 11, x: 0.25, y: 0.75 }

  it('marca ou move o ponto do borne naquele recorte', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    expect(await salvarPontoRecorte(cliente, ponto)).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_recorte_pontos'], ['upsert', ponto, { onConflict: 'recorte_id,borne_id' }], ['select', 'id'],
    ])
  })

  it('nenhuma linha volta: false', async () => {
    for (const resposta of semLinha)
      expect(await salvarPontoRecorte(gravador(resposta).cliente, ponto)).toBe(false)
  })
})

describe('publicarRecorte', () => {
  it('publica só se a imagem ainda for a conferida', async () => {
    const { cliente, chamadas } = gravador(voltouUma)
    expect(await publicarRecorte(cliente, 4, 'recortes/aa.png')).toBe(true)
    expect(chamadas).toEqual([
      ['from', 'quadro_recortes'], ['update', { publicado: true }], ['eq', 'id', 4], ['eq', 'arquivo', 'recortes/aa.png'],
      ['select', 'id'],
    ])
  })

  // o erro é, por exemplo, o do banco quando falta ponto em algum borne
  it('nenhuma linha volta ou o banco recusa: false', async () => {
    for (const resposta of semLinha)
      expect(await publicarRecorte(gravador(resposta).cliente, 4, 'recortes/aa.png')).toBe(false)
  })
})

describe('tirarDoAr', () => {
  it.each([['quadro_pecas', 'publicada'], ['quadro_recortes', 'publicado']])(
    '%s: desliga a coluna %s',
    async (tabela: 'quadro_pecas' | 'quadro_recortes', coluna: string) => {
      const { cliente, chamadas } = gravador(voltouUma)
      expect(await tirarDoAr(cliente, tabela, 4)).toBe(true)
      expect(chamadas).toEqual([['from', tabela], ['update', { [coluna]: false }], ['eq', 'id', 4], ['select', 'id']])
    },
  )

  it('nenhuma linha volta: false', async () => {
    for (const resposta of semLinha)
      for (const tabela of ['quadro_pecas', 'quadro_recortes'] as const)
        expect(await tirarDoAr(gravador(resposta).cliente, tabela, 4)).toBe(false)
  })
})

describe('endereço da imagem privada', () => {
  // o endereço assinado vale sozinho até vencer, mesmo depois de "Tirar do ar": por isso ele dura pouco
  it('vence em um minuto', async () => {
    const pedidos: [string, number][] = []
    const cliente = {
      storage: {
        from: () => ({
          createSignedUrl: async (arquivo: string, segundos: number) => {
            pedidos.push([arquivo, segundos])
            return { data: { signedUrl: 'https://exemplo.test/assinado' }, error: null }
          },
        }),
      },
    } as unknown as SupabaseClient
    expect(await urlDaPeca(cliente, 'recortes/1.png')).toBe('https://exemplo.test/assinado')
    expect(pedidos).toEqual([['recortes/1.png', 60]])
  })
})
