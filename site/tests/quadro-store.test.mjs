import assert from 'node:assert/strict'
import { test } from 'node:test'
import { criarStore } from '../src/quadro/store.ts'

const armazemFalso = (inicial = {}) => {
  const dados = { ...inicial }
  return {
    dados,
    getItem: chave => (chave in dados ? dados[chave] : null),
    setItem: (chave, valor) => { dados[chave] = valor },
    removeItem: chave => { delete dados[chave] }
  }
}
const pedido = id => ({ id, numero: id, itens: [] })
const obs = id => ({ id, pedidoId: 'p1', itemId: null, texto: 'x', em: '2026-12-08T15:00:00.000Z' })

test('salvar e listar guardam pedidos e atualizam o mesmo id', () => {
  const store = criarStore(armazemFalso())
  store.salvar(pedido('p1'))
  store.salvar(pedido('p2'))
  store.salvar({ ...pedido('p1'), numero: 'novo' })
  assert.deepEqual(store.listar().map(p => p.id), ['p1', 'p2'])
  assert.equal(store.listar().find(p => p.id === 'p1').numero, 'novo')
})

test('os dados sobrevivem a um novo store sobre o mesmo armazém, na chave vp-quadro-v1', () => {
  const armazem = armazemFalso()
  criarStore(armazem).salvar(pedido('p1'))
  assert.ok('vp-quadro-v1' in armazem.dados)
  assert.equal(criarStore(armazem).listar().length, 1)
})

test('remover tira só o pedido pedido', () => {
  const store = criarStore(armazemFalso())
  store.salvar(pedido('p1'))
  store.salvar(pedido('p2'))
  store.remover('p1')
  assert.deepEqual(store.listar().map(p => p.id), ['p2'])
})

test('registrar e observacoes guardam as observações', () => {
  const store = criarStore(armazemFalso())
  store.registrar(obs('o1'))
  store.registrar(obs('o2'))
  assert.deepEqual(store.observacoes().map(o => o.id), ['o1', 'o2'])
})

test('reiniciar apaga pedidos e observações', () => {
  const store = criarStore(armazemFalso())
  store.salvar(pedido('p1'))
  store.registrar(obs('o1'))
  store.reiniciar()
  assert.deepEqual(store.listar(), [])
  assert.deepEqual(store.observacoes(), [])
})

test('armazenamento cheio faz salvar lançar a mensagem clara e não perde o que já havia', () => {
  const armazem = armazemFalso()
  const store = criarStore(armazem)
  store.salvar(pedido('p1'))
  armazem.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError') }
  assert.throws(() => store.salvar(pedido('p2')), { message: 'O armazenamento está cheio. Exporte os pedidos ou apague os de teste.' })
  assert.deepEqual(store.listar().map(p => p.id), ['p1'])
})

test('armazém ilegível: o store funciona em memória', () => {
  const armazem = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') }, removeItem: () => {} }
  const store = criarStore(armazem)
  store.salvar(pedido('p1'))
  assert.deepEqual(store.listar().map(p => p.id), ['p1'])
})

test('conteúdo corrompido no armazém vira lista vazia em vez de quebrar', () => {
  const store = criarStore(armazemFalso({ 'vp-quadro-v1': '{não é json' }))
  assert.deepEqual(store.listar(), [])
})
