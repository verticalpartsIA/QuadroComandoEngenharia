import assert from 'node:assert/strict'
import { test } from 'node:test'
import demo from '../catalogo/demo.json' with { type: 'json' }
import { acharRevisao, validarCatalogo } from '../src/quadro/catalogo.ts'

test('o catálogo de demonstração é válido e cobre o 7,5 kW / 220 V sem casa de máquinas', () => {
  const catalogo = validarCatalogo(demo)
  const revisao = acharRevisao(catalogo, { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 })
  assert.ok(revisao.itens.some(i => i.etiqueta.familia === 'quadro'))
  assert.ok(revisao.itens.some(i => i.etiqueta.familia === 'fio'))
})
