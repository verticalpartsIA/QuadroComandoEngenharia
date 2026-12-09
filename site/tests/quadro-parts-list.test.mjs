import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { lerPartsList, lerPartsListRaw, linhasSemMarca, marcasSemDescricao } from '../tools/parts-list.ts'

const texto = readFileSync(new URL('./fixtures/zl-parts-list.txt', import.meta.url), 'utf8')
const itens = lerPartsList(texto)
const achar = (tag, local) => itens.find(item => item.tag === tag && (!local || item.local === local))

test('lê as linhas do bloco da esquerda com tag, local, significado e posição', () => {
  assert.deepEqual(achar('QFB1'), { tag: 'QFB1', local: 'Control cabinat', significado: 'Safety circuit breaker', posicao: '/10.6:D' })
  assert.deepEqual(achar('SW'), { tag: 'SW', local: 'Control cabinat', significado: 'Run contactor', posicao: '/17.2:D' })
  assert.equal(achar('MCTC-KCB-B4A-F1').significado, 'Door/light curtain fuse')
})

test('lê também o bloco da direita da mesma linha', () => {
  assert.deepEqual(achar('ECL'), { tag: 'ECL', local: 'Car', significado: 'Capsules emergency lighting', posicao: '/40.3:E' })
  assert.deepEqual(achar('PES1'), { tag: 'PES1', local: 'Hoistway', significado: 'Handle stop button', posicao: '/42.2:B' })
})

test('a mesma tag em locais diferentes vira itens diferentes', () => {
  assert.equal(achar('QF', 'Power box').significado, 'Main switch')
  assert.equal(achar('QF', 'Control cabinat').significado, 'Main switch')
})

test('cabeçalhos e carimbo da folha não viram item', () => {
  for (const item of itens) {
    assert.ok(item.tag.length > 0)
    assert.ok(!['Mark', 'Location', 'Meaning', 'Version', 'Date'].includes(item.tag), item.tag)
    assert.match(item.posicao, /^\/[\d.a-z]+:[A-Z]/)
  }
})

test('linha sem marca no PDF não é inventada: aparece só na lista de linhas sem marca', () => {
  assert.ok(!itens.some(item => item.significado === 'Brake contactor'))
  assert.ok(linhasSemMarca(texto).some(l => l.significado === 'Brake contactor' && l.local === 'Control cabinat' && l.posicao === '/17.3:D'))
})

test('marcas sem descrição na mesma linha vão para conferência da Engenharia', () => {
  assert.ok(marcasSemDescricao(texto).includes('EDP1'))
  assert.ok(!marcasSemDescricao(texto).includes('QFB1'))
})

test('o modo raw recupera BY e CID que o modo layout perde, sem repetir o que já foi lido', () => {
  const raw = 'BY Control cabinat Brake contactor /17.3:D'+String.fromCharCode(10)+'CID Control cabinat Emergency electric operation down button /14.5:B'+String.fromCharCode(10)+'QFB1 Control cabinat Safety circuit breaker /10.6:D'
  const extra = lerPartsListRaw(raw, itens)
  assert.deepEqual(extra.map(i => i.tag), ['BY', 'CID'])
  assert.equal(extra[0].posicao, '/17.3:D')
})
