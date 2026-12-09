import assert from 'node:assert/strict'
import { test } from 'node:test'
import fixture from './fixtures/catalogo-teste.json' with { type: 'json' }
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { dadosFolha } from '../src/quadro/folha.ts'
import { criarPedido, marcarItem, observar } from '../src/quadro/pedido.ts'

const catalogo = () => validarCatalogo(structuredClone(fixture))
const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const novo = c => criarPedido(c, { numero: 'A-1', cliente: 'C', obra: 'O', destino: 'D', variante }, [], () => '2026-12-08T15:00:00.000Z')

test('com peça sem código a folha fica bloqueada e diz o motivo', () => {
  const c = catalogo()
  const folha = dadosFolha(novo(c), c)
  assert.equal(folha.bloqueada, true)
  assert.ok(folha.motivos.includes('SW: código de peça pendente'))
})

test('a linha do item pendente mostra PENDENTE no código', () => {
  const c = catalogo()
  const linha = dadosFolha(novo(c), c).linhas.find(l => l.tag === 'SW')
  assert.equal(linha.codigoPeca, 'PENDENTE')
  assert.equal(dadosFolha(novo(c), c).linhas.find(l => l.tag === 'QF').codigoPeca, 'VPMP-T02')
})

test('depois de preencher o código no catálogo a folha desbloqueia', () => {
  const c = catalogo()
  c.revisoes[0].itens.find(i => i.id === 'sw').codigoPeca = 'VPMP-T99'
  const folha = dadosFolha(novo(c), c)
  assert.equal(folha.bloqueada, false)
  assert.deepEqual(folha.motivos, [])
})

test('autotuning e procedimentos ficam PENDENTE enquanto não há texto aprovado', () => {
  const c = catalogo()
  const folha = dadosFolha(novo(c), c)
  assert.equal(folha.autotuning, 'PENDENTE')
  assert.equal(folha.procedimentos, 'PENDENTE')
})

test('as linhas trazem o que foi flegado e a observação do item', () => {
  const c = catalogo()
  const pedido = observar(marcarItem(novo(c), 'qf', true, () => 'agora'), 'qf', 'trilho deslocado')
  const linha = dadosFolha(pedido, c).linhas.find(l => l.tag === 'QF')
  assert.equal(linha.feito, true)
  assert.equal(linha.observacao, 'trilho deslocado')
  assert.equal(dadosFolha(pedido, c).linhas.find(l => l.tag === 'SW').feito, false)
})

test('a folha usa a revisão fixada no pedido', () => {
  const c = catalogo()
  const pedido = novo(c)
  const r2 = structuredClone(c.revisoes[0])
  r2.revisao = 2
  r2.itens.find(i => i.id === 'sw').codigoPeca = 'VPMP-T99'
  c.revisoes.push(r2)
  assert.equal(dadosFolha(pedido, c).bloqueada, true)
})
