import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ROLOS, acharRolo, medidaDoRolo, zplConfigurarRolo } from '../src/quadro/rolos.ts'

test('os quatro rolos da fábrica estão na lista, com as medidas certas', () => {
  assert.deepEqual(ROLOS.map(r => [r.id, r.larguraMm, r.alturaMm]), [
    ['quadro-150', 150, 150], ['quadro-100', 100, 100], ['componentes-20x30', 103, 30], ['fios-25x15', 103, 15]
  ])
})

test('medidaDoRolo converte milímetros em pontos da ZT230 (12 por mm)', () => {
  assert.deepEqual(medidaDoRolo(acharRolo('quadro-150')), { largura: 1800, comprimento: 1800 })
  assert.deepEqual(medidaDoRolo(acharRolo('quadro-100')), { largura: 1200, comprimento: 1200 })
  assert.deepEqual(medidaDoRolo(acharRolo('componentes-20x30')), { largura: 1236, comprimento: 360 })
  assert.deepEqual(medidaDoRolo(acharRolo('fios-25x15')), { largura: 1236, comprimento: 180 })
})

test('o ajuste do rolo liga o sensor de espaço, o ribbon, grava na impressora e calibra', () => {
  const zpl = zplConfigurarRolo(acharRolo('componentes-20x30'))
  assert.equal(zpl, '^XA^MNY^MTT^PW1236^LL360^LH0,0^JUS^XZ\n~JC')
  assert.ok(zplConfigurarRolo(acharRolo('quadro-150')).startsWith('^XA^MNY^MTT^PW1800^LL1800'))
})

test('id desconhecido cai no rolo padrão em vez de quebrar a tela', () => {
  assert.equal(acharRolo('nao-existe').id, 'quadro-100')
})
