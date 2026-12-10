import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AJUSTE_PADRAO, lerAjustes, limparAjuste } from '../src/quadro/ajuste.ts'
import { fiosZpl, testeZpl } from '../src/quadro/zpl.ts'

const comp = id => ({ id, itemId: id, familia: 'componente', bloco: 'x', linhas: ['SW'], pendente: false, excede: false, editada: false })
const xs = zpl => [...zpl.matchAll(/\^FO(-?\d+),\d+\^A0N/g)].map(m => Number(m[1]))

test('o ajuste do rolo 15 × 25 move a 1ª coluna e usa a distância medida entre colunas', () => {
  const zpl = fiosZpl(['a', 'b', 'c', 'd'].map(comp), AJUSTE_PADRAO.fios)
  assert.deepEqual(xs(zpl), [78, 378, 678, 978]) // 6 mm + margem de 6 pontos, passo de 25 mm
  assert.ok(zpl.includes('^PW1248'), 'não passa da cabeça de 104 mm')
})

test('a linha de teste desenha o contorno das 4 etiquetas e das 2 de cabo', () => {
  assert.equal((testeZpl(false, AJUSTE_PADRAO.fios).match(/\^GB300,180,3/g) ?? []).length, 4)
  assert.equal((testeZpl(true, AJUSTE_PADRAO.cabos).match(/\^GB600,360,3/g) ?? []).length, 2)
})

test('ajuste fora dos limites ou estragado não passa', () => {
  assert.deepEqual(limparAjuste('fios', { deslocamentoMm: 99, passoMm: 1 }), { deslocamentoMm: 15, passoMm: 22 })
  assert.deepEqual(limparAjuste('fios', { deslocamentoMm: NaN }), AJUSTE_PADRAO.fios)
  assert.deepEqual(lerAjustes(), AJUSTE_PADRAO)
})
