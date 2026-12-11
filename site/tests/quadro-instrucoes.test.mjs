import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido } from '../src/quadro/pedido.ts'
import { montarEtiquetas } from '../src/quadro/etiquetas.ts'
import { cabosDaMaquina } from '../src/quadro/instrucoes.ts'

const catalogo = validarCatalogo(JSON.parse(readFileSync(new URL('../catalogo/mrl-220v-7.5kw.r13.json', import.meta.url), 'utf8')))
const dados = { numero: '001', cliente: 'C', obra: 'O', destino: 'D', variante: { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 } }
const cabos = cabosDaMaquina(montarEtiquetas(criarPedido(catalogo, dados, []), catalogo))

test('a folha de instruções traz os cabos da máquina com as vias de cada um', () => {
  assert.deepEqual(cabos.map(c => [c.id, c.vias.length]), [['motor', 4], ['freio1', 2], ['freio2', 2], ['sinais', 6], ['encoder', 0], ['limitador-chave', 3], ['limitador-bobinas', 4], ['ULS1', 2], ['DLS1', 2], ['poco-DA', 10]])
  for (const c of cabos) assert.ok(c.quadro && c.maquina, c.id)
})

test('cada via mostra a ponta do quadro e a da máquina, com o de/para invertido', () => {
  const vias = cabos.flatMap(c => c.vias)
  for (const v of vias.filter(v => v.quadro)) assert.deepEqual([v.quadro.de, v.quadro.para], [v.maquina.para, v.maquina.de])
  assert.deepEqual(vias.filter(v => v.quadro?.sinal === '301').map(v => `${v.quadro.de}>${v.maquina.de}`), ['MT 7>COM2', 'MT 8>COM3', 'MT 9>COM1', 'KCB BD 1>ULS1', 'KCB BE 1>DLS1'])
})

test('os dois 202 do limitador vão um para cada bobina', () => {
  const bobinas = cabos.find(c => c.id === 'limitador-bobinas').vias
  assert.deepEqual(bobinas.filter(v => v.quadro.sinal === '202').map(v => `${v.quadro.de}>${v.maquina.de}`), ['XB 202>RTD', 'XB 202>RRD'])
})

test('a tabela do poço traz as duas derivações e o terra só no micro', () => {
  const poco = cabos.find(c => c.id === 'poco-DA')
  assert.deepEqual(poco.derivacoes.map(d => d[2]), ['PARA: MICRO FLSU', 'PARA: MICRO FLSD'])
  assert.deepEqual(poco.vias.filter(v => !v.quadro).map(v => v.maquina.de), ['FLSU', 'FLSD'])
})
