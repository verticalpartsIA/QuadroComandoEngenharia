import { describe, expect, it } from './vitest-minimo.ts'
import { decidirResposta, doEquipamento, extrairCodigos, normalizarCodigo, type Ficha } from '../src/lib/codigo.ts'

describe('extrairCodigos', () => {
  it.each([
    'estou com o Erro 39', 'ERR 39', 'err39', 'erro39', 'E39', 'error 39', 'falha 39', 'Er39', 'erro nº 39', 'código 39',
  ])('reconhece %s', (texto) => expect(extrairCodigos(texto)).toEqual(['Err39']))

  it('completa com zero', () => expect(extrairCodigos('erro 7')).toEqual(['Err07']))

  it('pega vários sem repetir', () =>
    expect(extrairCodigos('erro 39, depois err41 e erro 39')).toEqual(['Err39', 'Err41']))

  it.each(['elevador de 39 andares', 'borne E1', 'o quadro não sobe', 'erro de porta', 'erro 1234', 'fio 301'])(
    'não inventa código em %s',
    (texto) => expect(extrairCodigos(texto)).toEqual([]),
  )

  // Andar, contagem e tempo não são código: mostrar outra ficha seria responder errado.
  it.each([
    'deu erro no 2 andar', 'falha no 5 andar', 'falha no 1', 'código no 7', 'erro 2 andar', 'falha 5° andar',
    'deu falha 2 vezes hoje', 'deu erro 3 vezes', 'falha 1 vez por dia', 'deu erro 2x', 'falha 30 segundos depois',
    'erro 10 minutos depois de ligar', 'falha 2 dias seguidos', 'o código 12 do cliente', 'código 15 do pedido',
    'borne E12', 'placa E10', 'conector e 39', 'andar 12 e 39 parados',
  ])('não confunde %s com código', (texto) => expect(extrairCodigos(texto)).toEqual([]))

  it.each([
    'Erro: 39', 'erro - 39', 'Err-39', 'E-39', 'Err.39', 'erro número 39', 'erro numero 39', 'erro n. 39',
    'erro n° 39', 'ERRO 039', 'erro 39 no 2 andar', 'deu erro 39 duas vezes',
  ])('reconhece também %s', (texto) => expect(extrairCodigos(texto)).toEqual(['Err39']))
})

describe('normalizarCodigo (o que o administrador digita no campo Código)', () => {
  it.each([['39', 'Err39'], ['err 7', 'Err07'], ['E39', 'Err39'], [' Erro 39 ', 'Err39']])('%s vira %s', (digitado, salvo) =>
    expect(normalizarCodigo(digitado)).toBe(salvo),
  )

  it('vazio é ficha sem código', () => expect(normalizarCodigo('  ')).toBeNull())

  it.each(['ABC', 'erro 39 e 41', 'erro 39 do motor', '1234'])('recusa %s', (digitado) =>
    expect(normalizarCodigo(digitado)).toBeUndefined(),
  )
})

const ficha = (id: number, codigo: string, extra: Partial<Ficha> = {}): Ficha => ({
  id, codigo, equipamento: 'Equipamento A', titulo: 'Teste', resposta: 'Teste', status: 'aprovada', ...extra,
})

describe('decidirResposta', () => {
  it('sem código', () => expect(decidirResposta([], [])).toEqual({ tipo: 'sem_codigo' }))

  it('rascunho não é resposta, mesmo que venha da consulta', () =>
    expect(decidirResposta(['Err39'], [ficha(1, 'Err39', { status: 'rascunho' })])).toEqual({
      tipo: 'nao_encontrado',
      codigos: ['Err39'],
    }))

  it('mostra a ficha aprovada', () => {
    const f = ficha(1, 'Err39')
    expect(decidirResposta(['Err39'], [f])).toEqual({ tipo: 'mostrar', fichas: [f], faltando: [] })
  })

  it('mesmo código em dois equipamentos: pergunta qual', () => {
    const a = ficha(1, 'Err39')
    const b = ficha(2, 'Err39', { equipamento: 'Equipamento B' })
    expect(decidirResposta(['Err39'], [a, b])).toEqual({ tipo: 'qual_equipamento', codigos: ['Err39'], fichas: [a, b] })
  })

  it('informa o código que ficou sem ficha', () => {
    const f = ficha(1, 'Err39')
    expect(decidirResposta(['Err39', 'Err41'], [f])).toEqual({ tipo: 'mostrar', fichas: [f], faltando: ['Err41'] })
  })
})

describe('doEquipamento (depois que a pessoa escolhe)', () => {
  const a = ficha(1, 'Err39')
  const b = ficha(2, 'Err39', { equipamento: 'Equipamento B' })
  const soNoA = ficha(3, 'Err40')

  it('informa o código que não tem ficha em equipamento nenhum', () =>
    expect(doEquipamento(['Err39', 'Err41'], [a, b], 'Equipamento A')).toEqual({ fichas: [a], faltando: ['Err41'] }))

  it('informa o código que só tem ficha no outro equipamento', () =>
    expect(doEquipamento(['Err39', 'Err40'], [a, b, soNoA], 'Equipamento B')).toEqual({ fichas: [b], faltando: ['Err40'] }))
})
