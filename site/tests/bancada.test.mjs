import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const engineer = '12345678-1234-4234-8234-123456789001'
const operator = '12345678-1234-4234-8234-123456789002'
const outsider = '12345678-1234-4234-8234-123456789003'
const issueId = '12345678-1234-4234-8234-123456789004'
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function setup(context) {
  const db = new PGlite()
  context.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''app.test_user'', true), '''')::uuid';
    insert into auth.users values ('${engineer}'), ('${operator}'), ('${outsider}');
  `)
  await db.exec(await readFile(new URL('../supabase/bancada.sql', import.meta.url), 'utf8'))
  await db.exec(`
    insert into vp_bancada.members (id, name, role)
      values ('${engineer}', 'Engenharia VP', 'engenharia'), ('${operator}', 'Operador VP', 'operador');
  `)
  return db
}

async function rpc(db, actor, action, payload = {}, role = 'authenticated') {
  await db.exec(`reset role; set role ${role};`)
  await db.query("select set_config('app.test_user', $1, false)", [actor || ''])
  const result = await db.query('select public.vp_bancada_request($1, $2::jsonb) as result', [action, JSON.stringify(payload)])
  return result.rows[0].result
}

function publish(db, step = 1, previousRevision = 0, extra = {}) {
  return rpc(db, engineer, 'publish', {
    model: 'Caixa VP', step, previous_revision: previousRevision, title: 'Procedimento piloto',
    instructions: 'Conferir conforme desenho homologado.', checklist: ['Conferência registrada'], ...extra
  })
}

test('Acesso por membro, função protegida e publicação exclusiva da Engenharia', async context => {
  const db = await setup(context)
  await assert.rejects(rpc(db, null, 'board', {}, 'anon'), /permission denied/)
  await assert.rejects(rpc(db, outsider, 'board'), /precisa ser liberado/)
  await assert.rejects(rpc(db, operator, 'publish'), /Engenharia/)
  await assert.rejects(rpc(db, operator, 'create_order'), /Engenharia/)
  await assert.rejects(db.query('select * from vp_bancada.orders'), /permission denied/)
  await assert.rejects(rpc(db, engineer, 'create_order', { code: 'OP-1', model: 'Caixa VP' }), /Publique/)
  await assert.rejects(publish(db, 1, 0, { checklist: ['Item', 'Item'] }), /distintos/)
  await assert.rejects(publish(db, 1, 0, { image: 'data:image/svg+xml;base64,AAA=' }), /imagem/)
  const first = await publish(db, 1, 0, { image: photo })
  assert.equal(first.revision, 1)
  await assert.rejects(publish(db, 1), /outra revisão/)
  const second = await publish(db, 1, 1, { reference_from: first.id })
  assert.equal(await rpc(db, operator, 'procedure_image', { id: second.id }), photo)
  const board = await rpc(db, operator, 'board')
  assert.deepEqual(board.procedures.map(row => row.revision), [2, 1])
  assert.equal(board.procedures[0].reference_image, undefined)
})

test('Ordem completa com revisão fixa, checklist, evidência, desvio e liberação', async context => {
  const db = await setup(context)
  const first = await publish(db, 1, 0, { needs_photo: true })
  for (let step = 2; step <= 5; step++) await publish(db, step)
  const order = await rpc(db, engineer, 'create_order', { code: 'op-1', model: 'CAIXA VP' })
  const payload = { order_id: order.id, step: 1 }
  await assert.rejects(rpc(db, operator, 'begin', { ...payload, procedure_id: issueId }), /atualizado/)
  await assert.rejects(rpc(db, engineer, 'release', payload), /Conclua todas/)
  await rpc(db, operator, 'begin', { ...payload, procedure_id: first.id })
  await publish(db, 1, 1, { checklist: ['Novo item'] })
  await assert.rejects(rpc(db, operator, 'complete', { ...payload, checked: ['Novo item'], image: photo }), /todos os itens/)
  await assert.rejects(rpc(db, operator, 'complete', { ...payload, checked: first.checklist }), /foto obrigatória/)
  await rpc(db, operator, 'raise', { ...payload, id: issueId, description: 'Ajuste necessário', image: photo })
  await rpc(db, operator, 'raise', { ...payload, id: issueId, description: 'Ajuste necessário', image: photo })
  await rpc(db, operator, 'complete', { ...payload, checked: first.checklist, image: photo })
  await assert.rejects(rpc(db, operator, 'complete', { ...payload, checked: first.checklist, image: photo }), /mudou/)
  const detail = await rpc(db, operator, 'detail', payload)
  assert.equal(detail.executions[0].procedure_id, first.id)
  assert.equal(detail.executions[0].completed_by, 'Operador VP')
  assert.equal(detail.executions[0].has_photo, true)
  assert.equal(detail.issues.length, 1)
  assert.equal(await rpc(db, operator, 'execution_image', payload), photo)
  assert.equal(await rpc(db, operator, 'issue_image', { ...payload, id: issueId }), photo)

  const board = await rpc(db, operator, 'board')
  for (let step = 2; step <= 5; step++) {
    const procedure = board.procedures.find(item => item.step === step)
    const input = { order_id: order.id, step }
    await rpc(db, operator, 'begin', { ...input, procedure_id: procedure.id })
    await rpc(db, operator, 'complete', { ...input, checked: procedure.checklist })
  }
  await assert.rejects(rpc(db, engineer, 'release', payload), /desvios em aberto/)
  await assert.rejects(rpc(db, operator, 'resolve', { ...payload, id: issueId, resolution: 'Corrigido' }), /Engenharia/)
  await rpc(db, engineer, 'resolve', { ...payload, id: issueId, resolution: 'Corrigido e conferido.' })
  await rpc(db, engineer, 'set_serial', { ...payload, serial: 'cha-001' })
  await assert.rejects(rpc(db, operator, 'release', payload), /Engenharia/)
  await rpc(db, engineer, 'release', payload)
  const released = await rpc(db, operator, 'detail', payload)
  assert.equal(released.order.serial, 'CHA-001')
  assert.equal(released.order.released_by, 'Engenharia VP')
  assert.equal(released.issues[0].resolution, 'Corrigido e conferido.')
  await assert.rejects(rpc(db, engineer, 'set_serial', { ...payload, serial: '002' }), /já liberada/)
})
