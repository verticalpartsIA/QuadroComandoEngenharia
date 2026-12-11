import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { criarPedido } from '../src/quadro/pedido.ts'
import { montarEtiquetas } from '../src/quadro/etiquetas.ts'
import { LOCAIS, filtrar, localDe } from '../src/quadro/filtro.ts'

const catalogo = JSON.parse(readFileSync(new URL('../catalogo/mrl-220v-7.5kw.r21.json', import.meta.url), 'utf8'))
const dados = { numero: '001', cliente: 'C', obra: 'O', destino: 'D', variante: { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 } }
const todas = montarEtiquetas({ ...criarPedido(catalogo, dados, []), paradas: 4 }, catalogo).filter(e => e.familia !== 'quadro')

test('cada etiqueta tem exatamente um local', () => {
  const soma = LOCAIS.reduce((n, [local]) => n + filtrar(todas, { tamanho: 'todos', local }).length, 0)
  assert.equal(soma, todas.length)
})

test('15 × 25 da última altura traz só as vias da máquina e do limitador', () => {
  const so = filtrar(todas, { tamanho: 'fios', local: 'ultima-altura' })
  assert.deepEqual([...new Set(so.map(e => e.bloco))], ['vias-maquina'])
  assert.equal(so.length, 62)
})

test('itens que dividem o bloco vão para o local certo', () => {
  const local = (itemId, bloco) => localDe({ itemId, bloco })
  assert.equal(local('cabo-portas-pavimento', 'cabos-2-caixa-de-corrida'), 'pavimentos')
  assert.equal(local('cabo-portas-prumada-qc', 'cabos-2-caixa-de-corrida'), 'pavimentos')
  assert.equal(local('cabo-displays-deriv-maquina', 'cabos-2-caixa-de-corrida'), 'pavimentos')
  assert.equal(local('cabo-poco-DB', 'cabos-2-caixa-de-corrida'), 'poco')
  assert.equal(local('cabo-poco-DA-qc', 'cabos-2-caixa-de-corrida'), 'caixa-de-corrida')
  assert.equal(local('cabo-manobra-AA-qc', 'cabos-2-caixa-de-corrida'), 'caixa-de-corrida')
  assert.equal(local('via-pit-gts-1-qc', 'vias-caixa-de-corrida'), 'poco')
  assert.equal(local('via-pit-uls2-1-qc', 'vias-caixa-de-corrida'), 'caixa-de-corrida')
  assert.equal(local('qualquer', 'fios-1-pe'), 'quadro')
})
