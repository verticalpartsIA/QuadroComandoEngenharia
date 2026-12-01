// Resumo para bancada e ramos do diagrama. Dados inventados (o repositório é público).
import { describe, expect, it } from './vitest-minimo.ts'
import { ramos, caminhos } from '../src/lib/quadro/caminhos.ts'
import { resumoBancada } from '../src/lib/quadro/resumo.ts'
import { AVISO_RECORTE, bornesSemPonto, bornesSemPontoNoRecorte, podePublicarFoto, soPublicados } from '../src/lib/quadro/pontos.ts'
import type { PontoRecorte, Recorte } from '../src/lib/quadro/dados.ts'
import { acharBornes } from '../src/lib/quadro/busca.ts'
import type { Borne, Componente, Ligacao } from '../src/lib/quadro/tipos.ts'

const comp = (id: number, codigo: string): Componente =>
  ({ id, codigo, nome: codigo, tipo_desenho: 'conector', niveis: [1], apelidos: [] })
const borne = (id: number, componente_id: number, marcacao: string, par: number, rotulo = ''): Borne =>
  ({ id, componente_id, marcacao, rotulo, par, lado: 0 })
const l = (id: number, a: number, b: number, tipo: Ligacao['tipo'] = 'fio'): Ligacao => ({
  id, borne_a: a, borne_b: b, tipo, fechado_em: tipo === 'contato' ? ['viagem'] : [], cor: 'PT', secao_mm2: 0.75,
  comprimento_cm: id, numero_lista: id, situacao: 'confirmada', confirmada_por_nome: null, confirmada_em: null,
})

// AA 1..3 → BB; AA 3 → CC 1; CC 1 → DD 1 → EE 1 em sequência
const componentes = [comp(1, 'AA'), comp(2, 'BB'), comp(3, 'CC'), comp(4, 'DD'), comp(5, 'EE')]
const bornes = [
  borne(11, 1, '1', 0, 'ZZ'), borne(12, 1, '2', 1, 'K2'), borne(13, 1, '3', 2, 'ZZ'),
  borne(21, 2, '4', 0), borne(22, 2, '6', 1), borne(31, 3, '1', 0), borne(41, 4, '1', 0), borne(51, 5, '1', 0),
]
const ligacoes = [l(1, 11, 22), l(2, 12, 21), l(3, 13, 31), l(4, 31, 41), l(5, 41, 51, 'jumper')]
const trecho = (t: { de: number; para: number }) => [t.de, t.para]
const sem = new Set<number>()

describe('resumo para bancada', () => {
  const r = resumoBancada(1, bornes, componentes, ligacoes, sem)

  it('agrupa os destinos por componente, na ordem dos bornes de origem', () => {
    expect(r.grupos.map((g) => [g.componente, g.itens.map(trecho)])).toEqual([
      [2, [[11, 22], [12, 21]]], [3, [[13, 31]]],
    ])
    expect(r.total).toBe(3)
  })

  it('a continuação diz de onde sai cada trecho, em sequência e não todos do primeiro', () => {
    expect(r.grupos[1].seguintes.map(trecho)).toEqual([[31, 41], [41, 51]])
  })

  it('fio e jumper são seguidos; contato não', () => {
    const comContato = resumoBancada(1, bornes, componentes, [...ligacoes, l(6, 51, 22, 'contato')], sem)
    expect(comContato.grupos[1].seguintes.map(trecho)).toEqual([[31, 41], [41, 51]])
  })

  it('ligação entre bornes do próprio componente aparece uma vez', () => {
    const r2 = resumoBancada(1, bornes, componentes, [l(7, 11, 13, 'jumper')], sem)
    expect(r2.total).toBe(1)
    expect(r2.semLigacao).toEqual([12])
  })

  it('ramo oculto na origem ou na continuação marca o resumo como incompleto', () => {
    expect(resumoBancada(1, bornes, componentes, ligacoes, new Set([12])).incompletos).toEqual([12])
    expect(resumoBancada(1, bornes, componentes, ligacoes, new Set([41])).incompletos).toEqual([41])
    expect(r.incompletos).toEqual([])
  })

  it('arquivada não entra', () => {
    const arq = ligacoes.map((x) => (x.id === 1 ? { ...x, situacao: 'arquivada' as const } : x))
    expect(resumoBancada(1, bornes, componentes, arq, sem).total).toBe(2)
  })
})

describe('ramos do diagrama em linha', () => {
  it('cada ramo vai da origem até uma ponta', () => {
    const cadeias = ramos(caminhos(31, ligacoes, 'viagem'))
    expect(cadeias.map((c) => c.map((p) => p.para))).toEqual([[13], [41, 51]])
  })

  it('sem passos, sem ramos', () => {
    expect(ramos([])).toEqual([])
  })
})

describe('busca pelo rótulo gravado na peça', () => {
  it('acha pela posição e pelo rótulo', () => {
    expect(acharBornes('aa k2', componentes, bornes).map((b) => b.id)).toEqual([12])
    expect(acharBornes('AA 2', componentes, bornes).map((b) => b.id)).toEqual([12])
  })

  it('rótulo repetido na peça lista os dois', () => {
    expect(acharBornes('AA ZZ', componentes, bornes).map((b) => b.id)).toEqual([11, 13])
  })

  it('rótulo vazio não casa com termo vazio', () => {
    expect(acharBornes('', componentes, bornes)).toEqual([])
  })
})

describe('publicar a foto exige um ponto em cada borne', () => {
  const doAA = bornes.filter((b) => b.componente_id === 1)
  const ponto = (peca_id: number, borne_id: number) => ({ id: borne_id, peca_id, borne_id, x: 0.5, y: 0.5 })

  it('com um só marcado, lista os que faltam', () => {
    expect(bornesSemPonto(doAA, [ponto(7, 11)], 7).map((b) => b.id)).toEqual([12, 13])
  })

  it('ponto de outra foto não conta', () => {
    expect(bornesSemPonto(doAA, [ponto(8, 11), ponto(7, 12), ponto(7, 13)], 7).map((b) => b.id)).toEqual([11])
  })

  it('todos marcados: não falta nenhum', () => {
    expect(bornesSemPonto(doAA, [ponto(7, 11), ponto(7, 12), ponto(7, 13)], 7)).toEqual([])
  })
})

describe('publicar a foto exige que ela tenha aparecido na tela', () => {
  const pronta = { arquivo: 'componentes/1/a.jpg', publicada: false }
  const base = { peca: pronta, aberta: 'componentes/1/a.jpg', total: 3, faltam: 0 }

  it('foto na tela, todos os bornes marcados: pode', () => {
    expect(podePublicarFoto(base)).toBe(true)
  })

  it('foto que não abriu não pode, mesmo com todos os pontos gravados', () => {
    expect(podePublicarFoto({ ...base, aberta: null })).toBe(false)
  })

  it('outra foto na tela (a anterior, antes de trocar) não vale', () => {
    expect(podePublicarFoto({ ...base, aberta: 'componentes/1/antiga.jpg' })).toBe(false)
  })

  it.each([
    ['falta um borne', { faltam: 1 }],
    ['componente sem borne', { total: 0 }],
    ['já publicada', { peca: { ...pronta, publicada: true } }],
  ])('%s: não pode', (_nome: string, mudanca: object) => {
    expect(podePublicarFoto({ ...base, ...mudanca })).toBe(false)
  })
})

const recorte = (id: number, publicado: boolean, componentes: number[]): Recorte => ({
  id, nivel: 1, titulo: 'Recorte AA', folha: 'BB', arquivo: `recortes/${id}.png`, largura: 800, altura: 600,
  publicado, componentes,
})
const pontoDoRecorte = (recorte_id: number, borne_id: number): PontoRecorte =>
  ({ id: recorte_id * 100 + borne_id, recorte_id, borne_id, x: 0.5, y: 0.5 })

describe('publicar o recorte exige um ponto em cada borne dos componentes dele', () => {
  const doRecorte = recorte(7, false, [1, 3])
  const faltam = (pontos: PontoRecorte[]) => bornesSemPontoNoRecorte(bornes, doRecorte, pontos).map((b) => b.id)

  it('lista os bornes sem ponto, só dos componentes escolhidos', () => {
    expect(faltam([pontoDoRecorte(7, 11)])).toEqual([12, 13, 31])
  })

  it('ponto de outro recorte não conta', () => {
    expect(faltam([pontoDoRecorte(8, 11), ...[12, 13, 31].map((b) => pontoDoRecorte(7, b))])).toEqual([11])
  })

  it('borne de componente fora da lista nunca falta, e o ponto nele não cobre outro', () => {
    expect(faltam([pontoDoRecorte(7, 21), ...[11, 12, 13].map((b) => pontoDoRecorte(7, b))])).toEqual([31])
  })

  it('todos marcados: não falta nenhum', () => {
    expect(faltam([11, 12, 13, 31].map((b) => pontoDoRecorte(7, b)))).toEqual([])
  })

  it('recorte sem componente não tem borne', () => {
    expect(bornesSemPontoNoRecorte(bornes, recorte(7, false, []), [])).toEqual([])
  })
})

describe('fora do administrador, recorte não publicado não aparece', () => {
  it('saem o recorte e os pontos dele; os publicados ficam', () => {
    const noAr = recorte(1, true, [1])
    const pontos = [pontoDoRecorte(1, 11), pontoDoRecorte(2, 21), pontoDoRecorte(9, 31)]
    expect(soPublicados([noAr, recorte(2, false, [2])], pontos))
      .toEqual({ recortes: [noAr], pontosRecorte: [pontos[0]] })
  })
})

describe('aviso fixo do recorte', () => {
  it('tem o texto combinado, sem mudar nada', () => {
    expect(AVISO_RECORTE).toBe('Desenho do fabricante. Para ligar, vale a resposta confirmada.')
  })
})
