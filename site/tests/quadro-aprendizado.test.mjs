import assert from 'node:assert/strict'
import { test } from 'node:test'
import fixture from './fixtures/catalogo-teste.json' with { type: 'json' }
import { avisos, exportarRevisao, promoverRevisao } from '../src/quadro/aprendizado.ts'
import { acharRevisao, validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido } from '../src/quadro/pedido.ts'

const catalogo = () => validarCatalogo(structuredClone(fixture))
const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const obs = (id, itemId) => ({ id, pedidoId: 'p1', itemId, texto: 'x', em: '2026-12-08T15:00:00.000Z' })
const agora = () => '2026-12-09T10:00:00.000Z'

test('3 observações no mesmo item geram 1 aviso; 2 não geram', () => {
  assert.deepEqual(avisos([obs('1', 'sw'), obs('2', 'sw'), obs('3', 'sw'), obs('4', 'qf'), obs('5', 'qf')]), [{ itemId: 'sw', total: 3 }])
  assert.deepEqual(avisos([obs('1', 'sw'), obs('2', 'sw')]), [])
})

test('observações gerais (itemId nulo) nunca viram aviso, e o limite é configurável', () => {
  assert.deepEqual(avisos([obs('1', null), obs('2', null), obs('3', null)]), [])
  assert.deepEqual(avisos([obs('1', 'sw'), obs('2', 'sw')], 2), [{ itemId: 'sw', total: 2 }])
})

test('promoverRevisao cria a revisão seguinte, aplica as mudanças e não altera a original', () => {
  const original = catalogo().revisoes[0]
  const copia = structuredClone(original)
  const nova = promoverRevisao(original, [
    { itemId: 'sw', campo: 'codigoPeca', valor: 'VPMP-999' },
    { itemId: 'qf', campo: 'quantidade', valor: 2 },
    { itemId: 'cis1', remover: true }
  ], agora)
  assert.equal(nova.revisao, 2)
  assert.equal(nova.publicadaEm, '2026-12-09T10:00:00.000Z')
  assert.equal(nova.itens.find(i => i.id === 'sw').codigoPeca, 'VPMP-999')
  assert.equal(nova.itens.find(i => i.id === 'qf').quantidade, 2)
  assert.ok(!nova.itens.some(i => i.id === 'cis1'))
  assert.deepEqual(original, copia)
})

test('promoverRevisao adiciona item novo', () => {
  const original = catalogo().revisoes[0]
  const item = { ...original.itens[1], id: 'novo', tag: 'NOVO' }
  assert.ok(promoverRevisao(original, [{ adicionar: item }], agora).itens.some(i => i.id === 'novo'))
})

test('pedido criado na revisão 1 continua nela depois que a revisão 2 existe', () => {
  const c = catalogo()
  const pedido = criarPedido(c, { numero: 'A-1', cliente: 'C', obra: 'O', destino: 'D', variante }, [], agora)
  c.revisoes.push(promoverRevisao(c.revisoes[0], [{ itemId: 'qf', campo: 'quantidade', valor: 2 }], agora))
  assert.equal(pedido.revisao, 1)
  assert.equal(acharRevisao(c, variante, pedido.revisao).itens.find(i => i.id === 'qf').quantidade, 1)
  assert.equal(acharRevisao(c, variante).revisao, 2)
})

test('exportarRevisao gera JSON que passa em validarCatalogo', () => {
  const nova = promoverRevisao(catalogo().revisoes[0], [{ itemId: 'sw', campo: 'descricao', valor: 'Contator' }], agora)
  const texto = exportarRevisao(nova)
  assert.ok(texto.includes('\n  '))
  assert.equal(validarCatalogo({ revisoes: [JSON.parse(texto)] }).revisoes[0].revisao, 2)
})

test('mudança que aponta para item inexistente é recusada', () => {
  assert.throws(() => promoverRevisao(catalogo().revisoes[0], [{ itemId: 'nao-existe', remover: true }], agora), /item não encontrado/i)
})
