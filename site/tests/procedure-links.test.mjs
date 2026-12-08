import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readProcedureLink } from '../src/procedure-links.ts'

test('Reconhece referências HTTPS publicadas e preserva instruções sem links', () => {
  assert.deepEqual(readProcedureLink('[Desenho](https://docs.example.test/Desenho(Rev-A).pdf)'), {
    label: 'Desenho',
    href: 'https://docs.example.test/Desenho(Rev-A).pdf'
  })
  assert.equal(readProcedureLink('Use o desenho homologado.'), null)
  assert.equal(readProcedureLink('[Guia](http://docs.example.test/guia.pdf)'), null)
  assert.equal(readProcedureLink('[Guia](javascript:alert(1))'), null)
  assert.equal(readProcedureLink('[Guia](https://usuario:senha@docs.example.test/)'), null)
  assert.equal(readProcedureLink('[Guia](https://)'), null)
  assert.equal(readProcedureLink('[Guia](https://docs.example.test/arquivo com espaço)'), null)
})
