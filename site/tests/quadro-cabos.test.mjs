import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PADRAO_CABOS, calcularCaboManobra } from '../src/quadro/cabos.ts'

const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`)

test('padrão MRL (9 paradas, 3 m, poço 1,5, K 4,5, margem 2) confere com a planilha original', () => {
  const r = calcularCaboManobra(PADRAO_CABOS)
  assert.equal(r.ok, true)
  perto(r.curso, 24)
  perto(r.seio, 4.82)
  perto(r.cabine, 6.5)
  perto(r.total, 41.82)
  assert.equal(r.comprar, 42)
})

test('com casa de máquinas (MR) troca a margem pela distância do quadro ao furo', () => {
  const r = calcularCaboManobra({ ...PADRAO_CABOS, tipo: 'MR', distanciaMr: 4 })
  perto(r.total, 24 + 4.5 + 4.82 + 6.5 + 4)
  assert.match(r.extraRotulo, /furo/)
  assert.equal(calcularCaboManobra({ ...PADRAO_CABOS, tipo: 'MR', margemMrl: 99 }).total, r.total)
})

test('aceita texto vindo do campo da tela', () => {
  const r = calcularCaboManobra({ tipo: 'MRL', paradas: '9', pisoAPiso: '3.0', profundidadePoco: '1.5', overhead: '4.5', margemMrl: '2.0', distanciaMr: '4.0' })
  assert.equal(r.comprar, 42)
})

test('menos de 2 paradas e poço raso devolvem erro, não número', () => {
  const uma = calcularCaboManobra({ ...PADRAO_CABOS, paradas: 1 })
  assert.deepEqual(uma, { ok: false, erro: 'A quantidade de paradas deve ser no mínimo 2.' })
  assert.equal(calcularCaboManobra({ ...PADRAO_CABOS, paradas: '' }).ok, false)
  const raso = calcularCaboManobra({ ...PADRAO_CABOS, profundidadePoco: 0.15 })
  assert.equal(raso.ok, false)
  assert.match(raso.erro, /15 cm/)
})

test('a compra é o total arredondado para cima', () => {
  const r = calcularCaboManobra(PADRAO_CABOS)
  assert.ok(r.comprar >= r.total && r.comprar - r.total < 1)
})

test('curso já somado (cursoM) dispensa paradas e piso a piso', () => {
  const r = calcularCaboManobra({ tipo: 'MRL', cursoM: 27, profundidadePoco: 1.5, overhead: 4.5, margemMrl: 2 })
  assert.equal(r.ok, true)
  perto(r.total, 44.82)
  assert.equal(r.comprar, 45)
  assert.equal(calcularCaboManobra({ tipo: 'MRL', cursoM: 27, profundidadePoco: 0.1, overhead: 4.5 }).ok, false)
})
