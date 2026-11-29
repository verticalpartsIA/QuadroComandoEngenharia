import { describe, expect, it } from 'vitest'
import { lerLink, mensagemDeErro } from '../src/lib/access'

describe('lerLink', () => {
  it('lê os links de confirmação de cadastro e de nova senha', () => {
    expect(lerLink('#token_hash=abc123&type=email')).toEqual({ tokenHash: 'abc123', tipo: 'email' })
    expect(lerLink('#token_hash=abc123&type=recovery')).toEqual({ tokenHash: 'abc123', tipo: 'recovery' })
  })
  it('recusa link incompleto ou de outro tipo', () => {
    for (const h of ['', '#type=email', '#token_hash=&type=email', '#token_hash=a', '#token_hash=a&type=magiclink'])
      expect(lerLink(h)).toBeNull()
  })
})

describe('senha repetida', () => {
  it('explica que a senha nova precisa ser diferente', () => {
    expect(mensagemDeErro('New password should be different from the old password.')).toBe(
      'A nova senha precisa ser diferente da atual.',
    )
  })
})
