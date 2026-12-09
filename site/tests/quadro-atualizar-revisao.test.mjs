import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { atualizarRevisao, criarPedido, marcarItem, revisaoMaisNova } from '../src/quadro/pedido.ts'

const ler = nome => JSON.parse(readFileSync(new URL(`../catalogo/${nome}`, import.meta.url), 'utf8')).revisoes
const completo = () => validarCatalogo({ revisoes: [...ler('mrl-220v-7.5kw.r1.json'), ...ler('mrl-220v-7.5kw.r2.json'), ...ler('mrl-220v-7.5kw.r3.json'), ...ler('mrl-220v-7.5kw.r4.json')] })
const soR1 = () => validarCatalogo({ revisoes: ler('mrl-220v-7.5kw.r1.json') })
const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const dados = { numero: 'P-1', cliente: 'C', obra: 'O', destino: 'D', variante }

function pedidoNaR1() {
  const antigo = criarPedido(soR1(), dados, [])
  assert.equal(antigo.revisao, 1)
  return antigo
}

test('revisaoMaisNova avisa quando o catálogo tem revisão maior e fica quieta quando não tem', () => {
  assert.equal(revisaoMaisNova(pedidoNaR1(), completo()), 4)
  assert.equal(revisaoMaisNova(pedidoNaR1(), soR1()), null)
  assert.equal(revisaoMaisNova(criarPedido(completo(), dados, []), completo()), null)
})

test('atualizarRevisao leva para a r4, guarda o que foi feito nos itens que continuam e não mexe no original', () => {
  const catalogo = completo()
  let pedido = pedidoNaR1()
  const comum = ler('mrl-220v-7.5kw.r3.json')[0].itens.find(i => i.id === pedido.itens[0].itemId)
  assert.ok(comum, 'o primeiro item da r1 também existe na r4')
  pedido = marcarItem(pedido, comum.id, true)
  const copia = structuredClone(pedido)
  const r = atualizarRevisao(pedido, catalogo)
  assert.equal(r.pedido.revisao, 4)
  assert.equal(r.pedido.itens.length, 275)
  assert.equal(r.pedido.itens.find(i => i.itemId === comum.id).feito, true)
  assert.equal(r.mantidos + r.entram, 275)
  assert.equal(r.mantidos + r.saem.length, pedido.itens.length)
  assert.ok(r.entram > 0 && r.saem.length > 0)
  assert.deepEqual(pedido, copia)
  assert.ok(r.pedido.itens.filter(i => i.feito).length === 1)
})

test('atualizarRevisao avisa o que se perde nos itens que saem e recusa pedido já na revisão mais nova', () => {
  const catalogo = completo()
  const pedido = pedidoNaR1()
  const r3 = new Set(ler('mrl-220v-7.5kw.r4.json')[0].itens.map(i => i.id))
  const sai = pedido.itens.find(i => !r3.has(i.itemId))
  assert.ok(sai)
  const r = atualizarRevisao(marcarItem(pedido, sai.itemId, true), catalogo)
  assert.equal(r.saem.filter(s => s.feito).length, 1)
  assert.throws(() => atualizarRevisao(r.pedido, catalogo), /já está na revisão mais nova/)
})
