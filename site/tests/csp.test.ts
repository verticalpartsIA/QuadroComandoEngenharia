// A regra de segurança do site (public/.htaccess) tem de deixar carregar o que as telas usam.
// O servidor de desenvolvimento não lê o .htaccess: sem este teste, o bloqueio só aparece no site publicado.
// Rodar com: node --test tests/*.test.ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from './vitest-minimo.ts'

const htaccess = readFileSync(new URL('../public/.htaccess', import.meta.url), 'utf8')
const politica = htaccess.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? ''
const origens = (diretiva: string) =>
  politica.split(';').map((p) => p.trim().split(/\s+/)).find((p) => p[0] === diretiva)?.slice(1) ?? []
const supabase = origens('connect-src').filter((o) => o.endsWith('.supabase.co'))

describe('regra de segurança de conteúdo', () => {
  it('deixa mostrar a foto das peças, que vem do Supabase deste projeto', () => {
    expect(supabase.length).toBe(1)
    expect(origens('img-src').includes(supabase[0])).toBe(true)
  })

  it('não abre imagens para mais nenhum endereço', () => {
    expect(origens('img-src').filter((o) => !["'self'", 'data:', 'blob:'].includes(o))).toEqual(supabase)
  })
})
