import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalogo from './fixtures/catalogo-teste.json' with { type: 'json' }

test('A fixture de teste descreve a revisão 1 do quadro 7,5 kW / 220 V / MRL com diagrama ZL', () => {
  assert.equal(catalogo.revisoes.length, 1)
  const [revisao] = catalogo.revisoes
  assert.deepEqual(revisao.variante, { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 })
  assert.equal(revisao.diagrama, 'ZL')
  assert.equal(revisao.revisao, 1)
})

test('A fixture traz 6 itens em 3 blocos, com um código de peça pendente e fios em bandeira', () => {
  const [revisao] = catalogo.revisoes
  assert.equal(revisao.itens.length, 6)
  assert.deepEqual([...new Set(revisao.itens.map(item => item.bloco))].sort(), ['botoeira-inspecao', 'kcb-b4a', 'quadro'])
  assert.equal(revisao.itens.filter(item => item.codigoPeca === null).length, 1)
  const fio = revisao.itens.find(item => item.etiqueta.familia === 'fio')
  assert.equal(fio.etiqueta.pontaA.borne, 'KY4:12')
  assert.equal(fio.etiqueta.pontaA.componente, 'KCB-B4A')
  assert.equal(fio.etiqueta.pontaB.borne, 'CIS1:1')
})
