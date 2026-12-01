// Regras puras das conexões por obra. Todos os dados aqui são inventados (o repositório é público).
import { describe, expect, it } from './vitest-minimo.ts'
import { exportacao, filtrar, indicadores, metrosDe } from '../src/lib/conexoes/regras.ts'
import type { Linha, Obra } from '../src/lib/conexoes/dados.ts'

const linha = (id: number, campos: Partial<Linha> = {}): Linha => ({
  id, obra_id: 1, bloco: 1, ordem: id, tag: `T${id}`, rede: 'R', orig: 'AA', borne_orig: '1', term_orig: 'x',
  dest: 'BB', borne_dest: '2', term_dest: 'y', cor: 'azul', mm2: 1.5, corte: '10', obs_manual: '', perigo: false,
  alerta: false, montado: false, obs: '', alterada: false, antes: null, retirada: false, versao: 1,
  ...campos,
})

describe('metrosDe', () => {
  it('com seta: o comprimento original e o revisado, em cm', () => {
    expect(metrosDe('84→95')).toEqual({ original: 84, revisado: 95 })
    expect(metrosDe(' 84 → 95 ')).toEqual({ original: 84, revisado: 95 })
  })

  it('número só: os dois são ele', () => {
    expect(metrosDe('73')).toEqual({ original: 73, revisado: 73 })
  })

  it.each(['', '—', 'abc', '84→', '→95', '84→95→100', '73 cm', '-5'])('corte inválido conta 0: "%s"', (corte: string) => {
    expect(metrosDe(corte)).toEqual({ original: 0, revisado: 0 })
  })
})

describe('indicadores', () => {
  it('conta fios, montados, metros (de cm para m) e blocos', () => {
    const linhas = [
      linha(1, { corte: '84→95', montado: true }),
      linha(2, { corte: '73' }),
      linha(3, { bloco: 2, corte: '9→99' }),
      linha(4, { bloco: 2, corte: 'abc' }),
    ]
    expect(indicadores(linhas)).toEqual({
      total: 4, concluidos: 1, pendentes: 3, percentual: 25, metrosRevisados: 2.67, metrosOriginais: 1.66, blocos: 2,
    })
  })

  it('linha retirada fica fora de todos, inclusive da contagem de blocos', () => {
    const viva = linha(1, { corte: '50', montado: true })
    // montado em linha retirada o banco não deixa existir; mesmo assim não conta
    const retirada = linha(2, { bloco: 7, corte: '90→99', montado: true, retirada: true })
    expect(indicadores([viva, retirada])).toEqual(indicadores([viva]))
    expect(indicadores([viva, retirada])).toMatchObject({ total: 1, concluidos: 1, blocos: 1, metrosRevisados: 0.5 })
  })

  it('sem linha nenhuma, tudo zero (sem divisão por zero)', () => {
    const zero = {
      total: 0, concluidos: 0, pendentes: 0, percentual: 0, metrosRevisados: 0, metrosOriginais: 0, blocos: 0,
    }
    expect(indicadores([])).toEqual(zero)
    expect(indicadores([linha(1, { retirada: true })])).toEqual(zero)
  })
})

describe('filtrar', () => {
  const linhas = [
    linha(1, { tag: '#AA1', rede: 'Rede Um', orig: 'ORIGEM', borne_orig: 'K7', dest: 'DESTINO', borne_dest: 'Z9' }),
    linha(2, { bloco: 2, obs_manual: 'Nota do manual inventada' }),
    linha(3, { bloco: 2, retirada: true }),
  ]
  const ids = (l: Linha[]) => l.map((x) => x.id)

  it('sem busca, filtra só pelo bloco; a linha retirada continua visível', () => {
    expect(ids(filtrar(linhas, 'todos', ''))).toEqual([1, 2, 3])
    expect(ids(filtrar(linhas, 2, ''))).toEqual([2, 3])
    expect(ids(filtrar(linhas, 9, ''))).toEqual([])
  })

  it.each(['#aa1', 'rede um', 'origem', 'k7', 'destino', 'z9'])('acha sem diferenciar maiúsculas: %s', (busca: string) => {
    expect(ids(filtrar(linhas, 'todos', busca))).toEqual([1])
    expect(ids(filtrar(linhas, 'todos', busca.toUpperCase()))).toEqual([1])
  })

  it('acha pela observação manual, junto com o filtro de bloco', () => {
    expect(ids(filtrar(linhas, 'todos', 'do MANUAL'))).toEqual([2])
    expect(ids(filtrar(linhas, 1, 'do manual'))).toEqual([])
  })

  // os mesmos campos da página de referência: terminal, cor, corte e a observação da pessoa ficam de fora
  it('não procura nos outros campos', () => {
    const outra = [linha(1, { term_orig: 'qqq', term_dest: 'qqq', cor: 'qqq', corte: 'qqq', obs: 'qqq' })]
    expect(filtrar(outra, 'todos', 'qqq')).toEqual([])
  })
})

describe('exportacao', () => {
  const obra: Obra = {
    id: 1, modelo_id: 1, nome: 'Obra Teste', descricao: 'inventada', encerrada: false,
    criada_em: '2026-01-01T00:00:00Z', criada_por: null, criada_por_nome: 'Fulano Inventado',
  }

  it('leva versão, data, a obra e todas as linhas, inclusive as retiradas', () => {
    const linhas = [linha(1, { obs: 'com "aspas"\ne quebra' }), linha(2, { retirada: true })]
    const antes = Date.now()
    const saida = exportacao(obra, linhas)
    expect(saida).toMatchObject({ versao: '1.0', obra, linhas })
    expect(new Date(saida.data).toISOString()).toBe(saida.data)
    expect(Date.parse(saida.data) >= antes && Date.parse(saida.data) <= Date.now()).toBe(true)
    expect(JSON.parse(JSON.stringify(saida))).toEqual(saida)
  })
})
