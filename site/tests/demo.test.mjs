import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultDemo, runDemo } from '../src/demo.ts'

test('A demonstração preserva a revisão iniciada e libera após inspeção e tratamento do desvio', () => {
  const state = defaultDemo()
  const payload = { order_id: 'demo-expedicao', step: 5 }
  const checklist = state.procedures.find(procedure => procedure.step === 5).checklist
  runDemo(state, 'begin', { ...payload, procedure_id: 'demo-procedimento-5' })
  runDemo(state, 'publish', { model: 'CAIXA DEMO 48', step: 5, previous_revision: 1, title: 'Nova revisão',
    instructions: 'Conferência de exemplo.', checklist: ['Item novo'] })
  assert.throws(() => runDemo(state, 'complete', { ...payload, checked: checklist }), /foto obrigatória/)
  assert.throws(() => runDemo(state, 'complete', { ...payload, checked: ['Item novo'] }), /checklist/)
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR7sAAAAASUVORK5CYII='
  runDemo(state, 'complete', { ...payload, checked: checklist, image })
  assert.equal(runDemo(state, 'execution_image', payload), image)
  assert.equal(runDemo(state, 'detail', payload).executions.at(-1).procedure_id, 'demo-procedimento-5')
  assert.throws(() => runDemo(state, 'release', payload), /desvios em aberto/)
  runDemo(state, 'resolve', { ...payload, id: 'demo-desvio-1', resolution: 'Etiqueta simulada conferida.' })
  runDemo(state, 'release', payload)
  assert.ok(runDemo(state, 'detail', payload).order.released_at)
  assert.equal(defaultDemo().orders.find(order => order.id === payload.order_id).step, 5)
})
