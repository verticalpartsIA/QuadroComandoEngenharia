import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const htaccess = readFileSync(new URL('../public/.htaccess', import.meta.url), 'utf8')
const connect = htaccess.match(/connect-src ([^;]*);/)?.[1] ?? ''

test('o CSP deixa o site falar com o Zebra Browser Print local e com o Supabase, e com mais nada', () => {
  assert.deepEqual(connect.split(' ').sort(), ["'self'", 'http://localhost:9100', 'https://localhost:9101', 'https://udztutvvmnnvfqklucya.supabase.co'].sort())
})

test('o CSP continua sem liberar fontes, scripts nem estilos de fora', () => {
  assert.match(htaccess, /script-src 'self';/)
  assert.match(htaccess, /style-src 'self';/)
  assert.match(htaccess, /default-src 'self';/)
})
