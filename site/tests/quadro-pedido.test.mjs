import assert from 'node:assert/strict'
import { test } from 'node:test'
import fixture from './fixtures/catalogo-teste.json' with { type: 'json' }
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido, marcarItem, observar, pendencias, progresso } from '../src/quadro/pedido.ts'

const catalogo = () => validarCatalogo(structuredClone(fixture))
const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const dados = { numero: 'DEMO-001', cliente: 'Cliente de teste', obra: 'Obra de teste', destino: 'Rua Exemplo, 100', variante }
const instante = () => '2026-12-08T15:00:00.000Z'

test('criarPedido fixa a revisão, gera um item por peça do catálogo e começa tudo por fazer', () => {
  const pedido = criarPedido(catalogo(), dados, [], instante)
  assert.equal(pedido.revisao, 1)
  assert.equal(pedido.chave, 'mrl-220v-7.5kw')
  assert.equal(pedido.itens.length, 6)
  assert.ok(pedido.itens.every(item => item.feito === false && item.observacao === ''))
  assert.equal(pedido.observacaoGeral, '')
  assert.equal(pedido.criadoEm, '2026-12-08T15:00:00.000Z')
})

test('criarPedido recusa número repetido, sem ligar para maiúsculas, e não altera a lista existente', () => {
  const primeiro = criarPedido(catalogo(), dados, [], instante)
  const existentes = [primeiro]
  assert.throws(() => criarPedido(catalogo(), { ...dados, numero: ' demo-001 ' }, existentes, instante), /já existe um pedido/i)
  assert.equal(existentes.length, 1)
})

test('criarPedido recusa campos vazios com mensagem clara', () => {
  assert.throws(() => criarPedido(catalogo(), { ...dados, cliente: '  ' }, [], instante), /informe o cliente/i)
  assert.throws(() => criarPedido(catalogo(), { ...dados, obra: '' }, [], instante), /informe a obra/i)
  assert.throws(() => criarPedido(catalogo(), { ...dados, numero: '' }, [], instante), /informe o número do pedido/i)
  assert.throws(() => criarPedido(catalogo(), { ...dados, destino: '' }, [], instante), /informe o destino/i)
})

test('criarPedido recusa variante sem lista de peças', () => {
  assert.throws(
    () => criarPedido(catalogo(), { ...dados, variante: { casaMaquinas: false, tensao: 220, potenciaKw: 15 } }, [], instante),
    { message: 'Esta variante ainda não tem lista de peças. Peça à Engenharia para montá-la a partir da variante mais próxima.' }
  )
})

test('marcarItem devolve um pedido novo e não altera o original', () => {
  const original = criarPedido(catalogo(), dados, [], instante)
  const novo = marcarItem(original, 'qf', true, instante)
  assert.equal(novo.itens.find(i => i.itemId === 'qf').feito, true)
  assert.equal(novo.itens.find(i => i.itemId === 'qf').feitoEm, '2026-12-08T15:00:00.000Z')
  assert.equal(original.itens.find(i => i.itemId === 'qf').feito, false)
  assert.equal(marcarItem(novo, 'qf', false, instante).itens.find(i => i.itemId === 'qf').feitoEm, null)
})

test('marcarItem recusa item que não existe no pedido', () => {
  const pedido = criarPedido(catalogo(), dados, [], instante)
  assert.throws(() => marcarItem(pedido, 'nao-existe', true, instante), /item não encontrado/i)
})

test('observar grava a observação do item ou a geral', () => {
  const pedido = criarPedido(catalogo(), dados, [], instante)
  const comItem = observar(pedido, 'sw', '  Trilho mudou de lugar  ')
  assert.equal(comItem.itens.find(i => i.itemId === 'sw').observacao, 'Trilho mudou de lugar')
  assert.equal(observar(pedido, null, 'Cliente pediu pintura').observacaoGeral, 'Cliente pediu pintura')
  assert.equal(pedido.itens.find(i => i.itemId === 'sw').observacao, '')
})

test('progresso conta itens feitos e o total', () => {
  let pedido = criarPedido(catalogo(), dados, [], instante)
  assert.deepEqual(progresso(pedido), { feitos: 0, total: 6 })
  pedido = marcarItem(marcarItem(pedido, 'qf', true, instante), 'kcb', true, instante)
  assert.deepEqual(progresso(pedido), { feitos: 2, total: 6 })
})

test('pendencias lista um texto por peça sem código e ignora a etiqueta do quadro', () => {
  const c = catalogo()
  const pedido = criarPedido(c, dados, [], instante)
  assert.deepEqual(pendencias(pedido, c), ['SW: código de peça pendente'])
  c.revisoes[0].itens.find(i => i.id === 'quadro').codigoPeca = null
  assert.deepEqual(pendencias(pedido, c), ['SW: código de peça pendente'])
})
