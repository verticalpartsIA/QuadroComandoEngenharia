import assert from 'node:assert/strict'
import { test } from 'node:test'
import fixture from './fixtures/catalogo-teste.json' with { type: 'json' }
import { acharRevisao, chaveVariante, validarCatalogo, variantesDisponiveis } from '../src/quadro/catalogo.ts'

const copia = () => structuredClone(fixture)
const v75 = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }

test('validarCatalogo aceita a fixture', () => {
  const catalogo = validarCatalogo(copia())
  assert.equal(catalogo.revisoes.length, 1)
  assert.equal(catalogo.revisoes[0].itens.length, 6)
})

test('validarCatalogo rejeita tag repetida na mesma revisão', () => {
  const dados = copia()
  dados.revisoes[0].itens[1].tag = dados.revisoes[0].itens[0].tag
  assert.throws(() => validarCatalogo(dados), /tag repetida/)
})

test('validarCatalogo rejeita id repetido na mesma revisão', () => {
  const dados = copia()
  dados.revisoes[0].itens[1].id = dados.revisoes[0].itens[0].id
  assert.throws(() => validarCatalogo(dados), /id repetido/)
})

test('validarCatalogo rejeita quantidade zero', () => {
  const dados = copia()
  dados.revisoes[0].itens[0].quantidade = 0
  assert.throws(() => validarCatalogo(dados), /quantidade/)
})

test('validarCatalogo rejeita bloco vazio', () => {
  const dados = copia()
  dados.revisoes[0].itens[0].bloco = ''
  assert.throws(() => validarCatalogo(dados), /bloco/)
})

test('validarCatalogo rejeita tensão fora de 220, 380 e 440', () => {
  const dados = copia()
  dados.revisoes[0].variante.tensao = 110
  assert.throws(() => validarCatalogo(dados), /variante/)
})

test('acharRevisao sem número devolve a maior revisão e com número devolve a pedida', () => {
  const dados = copia()
  const segunda = structuredClone(dados.revisoes[0])
  segunda.revisao = 2
  dados.revisoes.push(segunda)
  const catalogo = validarCatalogo(dados)
  assert.equal(acharRevisao(catalogo, v75).revisao, 2)
  assert.equal(acharRevisao(catalogo, v75, 1).revisao, 1)
})

test('acharRevisao de variante sem lista explica o que fazer', () => {
  const catalogo = validarCatalogo(copia())
  assert.throws(
    () => acharRevisao(catalogo, { casaMaquinas: false, tensao: 220, potenciaKw: 15 }),
    { message: 'Esta variante ainda não tem lista de peças. Peça à Engenharia para montá-la a partir da variante mais próxima.' }
  )
})

test('chaveVariante identifica casa de máquinas, tensão e potência', () => {
  assert.equal(chaveVariante(v75), 'mrl-220v-7.5kw')
  assert.equal(chaveVariante({ casaMaquinas: true, tensao: 380, potenciaKw: 15 }), 'mr-380v-15kw')
})

test('variantesDisponiveis lista cada variante uma vez', () => {
  const dados = copia()
  dados.revisoes.push({ ...structuredClone(dados.revisoes[0]), revisao: 2 })
  assert.deepEqual(variantesDisponiveis(validarCatalogo(dados)), [v75])
})
