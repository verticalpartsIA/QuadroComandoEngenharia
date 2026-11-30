// Caminhos, resposta e busca das telas do quadro. Todos os dados aqui são inventados (o repositório é público).
import { describe, it, expect } from './vitest-minimo.ts'
import { caminhos, montarResposta } from '../src/lib/quadro/caminhos.ts'
import { acharBornes } from '../src/lib/quadro/busca.ts'
import { NIVEIS } from '../src/lib/quadro/tipos.ts'
import type { Borne, Componente, Estado, Ligacao } from '../src/lib/quadro/tipos.ts'
import type { Passo } from '../src/lib/quadro/caminhos.ts'

const l = (id: number, a: number, b: number, tipo: Ligacao['tipo'] = 'fio', fechado_em: Estado[] = []): Ligacao => ({
  id, borne_a: a, borne_b: b, tipo, fechado_em, cor: null, secao_mm2: null, comprimento_cm: null, numero_lista: null,
  situacao: 'confirmada', confirmada_por_nome: 'Fulano', confirmada_em: '2026-01-01T00:00:00Z',
})

// Todos os passos da árvore, nível por nível.
const todos = (passos: Passo[]): Passo[] => (passos.length ? [...passos, ...todos(passos.flatMap((p) => p.filhos))] : [])
const arestas = (passos: Passo[]) => todos(passos).map((p) => `${p.de}>${p.para}`)
const ids = (passos: Passo[]) => todos(passos).map((p) => p.ligacao.id).sort((a, b) => a - b)

describe('caminhos', () => {
  it('segue jumper e os dois fios do mesmo borne', () => {
    const passos = caminhos(1, [l(10, 1, 2), l(11, 1, 3), l(12, 3, 4, 'jumper')], 'viagem')
    expect(arestas(passos)).toEqual(['1>2', '1>3', '3>4'])
    expect(passos[1].filhos[0].ligacao.tipo).toBe('jumper')
  })

  // Critério de pronto da especificação: jumper e dois fios aparecem em todos os estados, não só em viagem.
  it.each(['viagem', 'parado', 'resgate'])('borne com jumper e dois fios mostra todos os ramos em %s', (estado) => {
    const ligacoes = [l(10, 1, 2), l(11, 1, 3), l(12, 1, 4, 'jumper'), l(13, 4, 5)]
    const r = montarResposta(1, ligacoes, new Set(), estado as Estado)
    expect(arestas(r.passos)).toEqual(['1>2', '1>3', '1>4', '4>5'])
    expect(r.diretos.map((p) => p.ligacao.id)).toEqual([10, 11, 12])
    expect(todos(r.passos).every((p) => !p.aberto)).toBe(true)
    expect(r.incompletos).toEqual([])
  })

  it('vale nos dois sentidos da ligação', () => {
    expect(arestas(caminhos(4, [l(10, 1, 2), l(11, 1, 3), l(12, 3, 4, 'jumper')], 'viagem')))
      .toEqual(['4>3', '3>1', '1>2'])
  })

  it('contato aberto aparece e o caminho para nele', () => {
    const passos = caminhos(1, [l(10, 1, 2, 'contato', ['viagem']), l(11, 2, 3)], 'parado')
    expect(passos).toHaveLength(1)
    expect(passos[0].aberto).toBe(true)
    expect(passos[0].filhos).toEqual([])
  })

  it('trocar o estado refaz o caminho', () => {
    const ligacoes = [l(10, 1, 2, 'contato', ['viagem']), l(11, 2, 3)]
    const passos = caminhos(1, ligacoes, 'viagem')
    expect(passos[0].aberto).toBe(false)
    expect(arestas(passos)).toEqual(['1>2', '2>3'])
    expect(arestas(caminhos(1, ligacoes, 'resgate'))).toEqual(['1>2'])
  })

  it('borne visto primeiro por contato aberto continua sendo seguido por outro caminho', () => {
    const ligacoes = [l(10, 1, 2, 'contato', ['resgate']), l(11, 1, 3), l(12, 3, 2, 'jumper'), l(13, 2, 4)]
    expect(arestas(caminhos(1, ligacoes, 'viagem'))).toEqual(['1>2', '1>3', '3>2', '2>4'])
  })

  it('laço de jumpers termina e não repete ligação', () => {
    const passos = caminhos(1, [l(10, 1, 2, 'jumper'), l(11, 2, 3, 'jumper'), l(12, 3, 1, 'jumper')], 'viagem')
    expect(ids(passos)).toEqual([10, 11, 12])
    // em largura: as duas ligações da origem ficam no primeiro nível
    expect(passos.map((p) => p.para)).toEqual([2, 3])
  })

  it('duas ligações entre os mesmos bornes aparecem as duas', () => {
    expect(ids(caminhos(1, [l(10, 1, 2), l(11, 2, 1, 'jumper')], 'viagem'))).toEqual([10, 11])
  })

  it('arquivada não entra', () => {
    const arquivada: Ligacao = { ...l(10, 1, 2), situacao: 'arquivada' }
    expect(arestas(caminhos(1, [arquivada, l(11, 1, 3)], 'viagem'))).toEqual(['1>3'])
  })
})

describe('montarResposta', () => {
  it('diretos são os passos de primeiro nível que não são contato', () => {
    const r = montarResposta(1, [l(10, 1, 2, 'contato', ['viagem']), l(11, 1, 3), l(12, 3, 4)], new Set(), 'viagem')
    expect(r.diretos.map((p) => p.para)).toEqual([3])
    expect(r.passos.map((p) => p.para)).toEqual([2, 3])
    expect(r.incompletos).toEqual([])
    expect(r.semLiberacao).toBe(false)
  })

  it('ramo confirmado mais ramo oculto avisa incompleto', () => {
    const r = montarResposta(1, [l(10, 1, 2)], new Set([1]), 'viagem')
    expect(r.incompletos).toEqual([1])
    expect(r.passos).toHaveLength(1)
    expect(r.semLiberacao).toBe(false)
  })

  it('oculto no meio ou no fim do caminho é anunciado uma vez, mesmo com laço', () => {
    const ligacoes = [l(10, 1, 2), l(11, 2, 3, 'jumper'), l(12, 3, 1), l(13, 3, 4, 'contato', ['viagem'])]
    expect(montarResposta(1, ligacoes, new Set([4, 3, 99]), 'viagem').incompletos).toEqual([3, 4])
  })

  it('oculto atrás de contato aberto não é anunciado', () => {
    const ligacoes = [l(10, 1, 2, 'contato', ['viagem']), l(11, 2, 3)]
    expect(montarResposta(1, ligacoes, new Set([2, 3]), 'parado').incompletos).toEqual([])
  })

  it('oculto do outro lado de contato aberto é anunciado se outro caminho chega lá', () => {
    const ligacoes = [l(10, 1, 2, 'contato', ['resgate']), l(11, 1, 3), l(12, 3, 2, 'jumper')]
    expect(montarResposta(1, ligacoes, new Set([2]), 'viagem').incompletos).toEqual([2])
  })

  it('borne só com ligação oculta é sem liberação', () => {
    const r = montarResposta(1, [], new Set([1]), 'viagem')
    expect(r.semLiberacao).toBe(true)
    expect(r.incompletos).toEqual([1])
  })

  it('borne sem ligação e sem oculto não é falta de liberação', () => {
    expect(montarResposta(1, [], new Set(), 'viagem').semLiberacao).toBe(false)
  })
})

describe('acharBornes', () => {
  const componente = (id: number, codigo: string, apelidos: string[] = []): Componente =>
    ({ id, codigo, nome: `Peça ${codigo}`, tipo_desenho: 'conector', niveis: [1], apelidos })
  const borne = (id: number, componente_id: number, marcacao: string): Borne =>
    ({ id, componente_id, marcacao, par: id, lado: 0 })
  const componentes = [componente(1, 'AA', ['Apelido']), componente(2, 'BB')]
  const bornes = [borne(1, 1, '2'), borne(2, 1, '12'), borne(3, 1, 'ZZ-'), borne(4, 2, '2'), borne(5, 2, 'X 1')]
  const achar = (texto: string) => acharBornes(texto, componentes, bornes).map((b) => b.id)

  it('busca "AA 2" não traz o 12', () => {
    expect(achar('AA 2')).toEqual([1])
  })

  it('busca aceita apelido, minúsculas e menos tipográfico', () => {
    expect(achar('  apelido   zz− ')).toEqual([3])
    expect(achar('aa zz–')).toEqual([3])
  })

  it('marcação com espaço é o resto da busca', () => {
    expect(achar('bb  x  1')).toEqual([5])
  })

  it('marcação solta repetida lista todos os componentes', () => {
    expect(achar('2')).toEqual([1, 4])
  })

  it('só o componente traz todos os bornes dele', () => {
    expect(achar('aa')).toEqual([1, 2, 3])
    expect(achar('APELIDO')).toEqual([1, 2, 3])
  })

  it('termo que é componente e também marcação não esconde nenhum dos dois', () => {
    const r = acharBornes('BB', componentes, [...bornes, borne(6, 1, 'BB')])
    expect(r.map((b) => b.id)).toEqual([4, 5, 6])
  })

  it('texto vazio ou componente desconhecido não acha nada', () => {
    expect(achar('   ')).toEqual([])
    expect(achar('CC 2')).toEqual([])
  })
})

describe('NIVEIS', () => {
  it('os 15 níveis estão em ordem', () => {
    expect(NIVEIS.map((n) => n.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    expect(NIVEIS.every((n) => n.titulo.length > 0)).toBe(true)
  })
})
