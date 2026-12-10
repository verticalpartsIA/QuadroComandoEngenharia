import assert from 'node:assert/strict'
import { test } from 'node:test'
import fixture from './fixtures/catalogo-teste.json' with { type: 'json' }
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { blocosDe, editarEtiqueta, montarEtiquetas, removerEtiqueta, selecionar } from '../src/quadro/etiquetas.ts'
import { criarPedido } from '../src/quadro/pedido.ts'

const catalogo = () => validarCatalogo(structuredClone(fixture))
const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const dados = { numero: 'DEMO-001', cliente: 'Cliente de teste', obra: 'Obra de teste', destino: 'Rua Exemplo, 100', variante }
const novoPedido = c => criarPedido(c, dados, [], () => '2026-12-08T15:00:00.000Z')

test('montarEtiquetas gera uma etiqueta por item e duas pontas por fio', () => {
  const c = catalogo()
  const todas = montarEtiquetas(novoPedido(c), c)
  assert.equal(todas.length, 7)
  assert.equal(new Set(todas.map(e => e.id)).size, 7)
})

test('etiqueta de componente com código de peça nulo vem pendente; com código não', () => {
  const c = catalogo()
  const todas = montarEtiquetas(novoPedido(c), c)
  assert.equal(todas.find(e => e.itemId === 'sw').pendente, true)
  assert.equal(todas.find(e => e.itemId === 'qf').pendente, false)
  assert.equal(todas.find(e => e.itemId === 'quadro').pendente, false)
})

test('o fio KY4:12 gera duas etiquetas-bandeira, uma por ponta, com o componente da própria ponta', () => {
  const c = catalogo()
  const fios = montarEtiquetas(novoPedido(c), c).filter(e => e.itemId === 'fio-ky4-12')
  assert.equal(fios.length, 2)
  const a = fios.find(e => e.pontaA.borne === 'KY4:12')
  const b = fios.find(e => e.pontaA.borne === 'CIS1:1')
  assert.equal(a.pontaA.componente, 'KCB-B4A')
  assert.deepEqual(a.linhas, ['KY4:12', 'KCB-B4A', 'KY4:12'])
  assert.equal(b.pontaA.componente, 'BOTOEIRA')
  assert.equal(a.familia, 'fio')
})

test('a etiqueta do quadro traz pedido, cliente, destino, tensão e potência', () => {
  const c = catalogo()
  const quadro = montarEtiquetas(novoPedido(c), c).find(e => e.familia === 'quadro')
  assert.deepEqual(quadro.linhas, ['DEMO-001', 'Cliente de teste', 'Obra de teste', 'Rua Exemplo, 100', '220 V · 7.5 kW'])
})

test('quantidade 3 de um componente gera 3 etiquetas com ids diferentes', () => {
  const c = catalogo()
  c.revisoes[0].itens.find(i => i.id === 'qf').quantidade = 3
  const qf = montarEtiquetas(novoPedido(c), c).filter(e => e.itemId === 'qf')
  assert.equal(qf.length, 3)
  assert.equal(new Set(qf.map(e => e.id)).size, 3)
})

test('selecionar sem filtro devolve tudo; por bloco e por id filtra', () => {
  const c = catalogo()
  const todas = montarEtiquetas(novoPedido(c), c)
  assert.equal(selecionar(todas, {}).length, todas.length)
  const botoeira = selecionar(todas, { blocos: ['botoeira-inspecao'] })
  assert.ok(botoeira.length >= 2 && botoeira.every(e => e.bloco === 'botoeira-inspecao'))
  assert.equal(selecionar(todas, { ids: [todas[2].id] }).length, 1)
})

test('blocosDe conta etiquetas por bloco', () => {
  const c = catalogo()
  const blocos = blocosDe(montarEtiquetas(novoPedido(c), c))
  assert.equal(blocos.find(b => b.bloco === 'botoeira-inspecao').total, 3)
  assert.equal(blocos.reduce((soma, b) => soma + b.total, 0), 7)
})

test('editarEtiqueta troca as linhas e marca editada, sem mexer no pedido original', () => {
  const c = catalogo()
  const original = novoPedido(c)
  const editado = editarEtiqueta(original, 'qf', ['QF', 'DISJUNTOR GERAL'])
  const qf = montarEtiquetas(editado, c).find(e => e.itemId === 'qf')
  assert.deepEqual(qf.linhas, ['QF', 'DISJUNTOR GERAL'])
  assert.equal(qf.editada, true)
  assert.equal(montarEtiquetas(original, c).find(e => e.itemId === 'qf').editada, false)
})

test('removerEtiqueta tira a etiqueta da lista', () => {
  const c = catalogo()
  const todas = montarEtiquetas(removerEtiqueta(novoPedido(c), 'cis1'), c)
  assert.ok(!todas.some(e => e.itemId === 'cis1'))
  assert.equal(todas.length, 6)
})

test('editar ou remover item inexistente é recusado', () => {
  const c = catalogo()
  assert.throws(() => editarEtiqueta(novoPedido(c), 'nao-existe', ['x']), /item não encontrado/i)
  assert.throws(() => removerEtiqueta(novoPedido(c), 'nao-existe'), /item não encontrado/i)
})

test('item de bandeira com umaPonta gera uma etiqueta só, com o borne duas vezes', () => {
  const c = catalogo()
  const item = c.revisoes[0].itens.find(i => i.etiqueta.familia === 'fio')
  item.etiqueta = { ...item.etiqueta, umaPonta: true }
  const doItem = montarEtiquetas(novoPedido(c), c).filter(e => e.itemId === item.id)
  assert.equal(doItem.length, 1)
  assert.deepEqual(doItem[0].linhas, [item.etiqueta.pontaA.borne, item.etiqueta.pontaA.componente, item.etiqueta.pontaA.borne])
})
