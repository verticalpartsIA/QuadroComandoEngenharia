import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido } from '../src/quadro/pedido.ts'
import { montarEtiquetas } from '../src/quadro/etiquetas.ts'
import { cabosDaMaquina } from '../src/quadro/instrucoes.ts'

const catalogo = validarCatalogo(JSON.parse(readFileSync(new URL('../catalogo/mrl-220v-7.5kw.r21.json', import.meta.url), 'utf8')))
const dados = { numero: '001', cliente: 'C', obra: 'O', destino: 'D', variante: { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 } }
const cabos = cabosDaMaquina(montarEtiquetas(criarPedido(catalogo, dados, []), catalogo))

test('a folha de instruções traz os cabos da máquina com as vias de cada um', () => {
  assert.deepEqual(cabos.map(c => [c.id, c.vias.length]), [['motor',4],['freio1',2],['freio2',2],['sinais',6],['encoder',0],['limitador-chave',3],['limitador-bobinas',4],['ULS1',2],['DLS1',2],['poco-DA',10],['manobra-AA',12],['manobra-AB',12],['manobra-AC',2],['portas-prumada',3],['displays-prumada',4],['porta-forca',3],['porta-sinais',6],['barreira',5],['GS1',2],['SOS',3],['DZU',3],['DZD',3],['FL1',3],['FL2',3],['pesagem',4],['ventilador',3],['luz',2],['COB1',0],['COB2',0],['DBR',3],['entrada',6],['luz-poco',0],['interfone',4],['ULS2',2],['DLS2',2],['GTS',3],['BFS1',3],['BFS2',3]])
  for (const c of cabos) assert.ok(c.quadro && (c.maquina || c.id === 'entrada'), c.id)
})

test('cada via mostra a ponta do quadro e a da máquina, com o de/para invertido', () => {
  const vias = cabos.flatMap(c => c.vias)
  for (const v of vias.filter(v => v.quadro && v.maquina)) assert.deepEqual([v.quadro.de, v.quadro.para], [v.maquina.para, v.maquina.de])
  assert.deepEqual(vias.filter(v => v.maquina && v.quadro?.sinal === '301').map(v => `${v.quadro.de}>${v.maquina.de}`), ['MT 7>COM2', 'MT 8>COM3', 'MT 9>COM1', 'KCB BD 1>ULS1', 'KCB BE 1>DLS1', 'AB 3>CB 3', 'DEN1 6>OPER. TA1', 'EDP1 4>BARR. COM', 'WT1 1>PES. 24V', 'KCB BD 1>ULS2', 'KCB BE 1>DLS2'])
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

test('com paradas, a folha mostra a prumada e uma derivação de portas e de botoeiras', () => {
  const todos = cabosDaMaquina(montarEtiquetas(criarPedido(catalogo, { ...dados, paradas: 5 }, []), catalogo))
  const pav = todos.filter(c => /^(portas|displays)-(prumada|deriv)$/.test(c.id))
  assert.deepEqual(pav.map(c => [c.id, c.vias.length]), [['portas-prumada', 3], ['portas-deriv', 0], ['displays-prumada', 4], ['displays-deriv', 0]])
  assert.deepEqual(pav[0].quadro, ['PPP · PORTAS', 'DE: QC KCB-B4A BA', 'PARA: PAVIMENTOS'])
  assert.deepEqual(pav[1].quadro.slice(0, 2), ['1DS · PORTA', 'DE: PPP'])
  for (const c of pav) assert.ok(c.quadro && c.maquina, c.id)
})
