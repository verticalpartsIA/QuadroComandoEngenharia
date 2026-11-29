import { describe, expect, it } from 'vitest'
import { mensagemDeErro, redirecionar, type Cadastro } from '../src/lib/access'

const c = (status: Cadastro['status'], role: Cadastro['role'] = null) => ({ status, role }) as Cadastro

describe('redirecionar', () => {
  it('sem login vai para a entrada', () => {
    for (const area of ['assistente', 'aguardando', 'admin'] as const)
      expect(redirecionar(area, false, null)).toBe('/entrar')
  })
  it('sem aprovação só vê a espera', () => {
    for (const cad of [null, c('pendente'), c('recusado'), c('suspenso', 'admin')]) {
      expect(redirecionar('assistente', true, cad)).toBe('/aguardando')
      expect(redirecionar('admin', true, cad)).toBe('/aguardando')
      expect(redirecionar('aguardando', true, cad)).toBeNull()
    }
  })
  it('aprovado entra; só administrador vê os pedidos', () => {
    expect(redirecionar('assistente', true, c('aprovado', 'cliente'))).toBeNull()
    expect(redirecionar('admin', true, c('aprovado', 'cliente'))).toBe('/assistente')
    expect(redirecionar('admin', true, c('aprovado', 'admin'))).toBeNull()
    expect(redirecionar('aguardando', true, c('aprovado', 'cliente'))).toBe('/assistente')
  })
})

describe('mensagemDeErro', () => {
  it('traduz o conhecido e não vaza o desconhecido', () => {
    expect(mensagemDeErro('Invalid login credentials')).toBe('E-mail ou senha incorretos.')
    expect(mensagemDeErro('pg: relation x')).toBe('Não foi possível concluir. Tente novamente.')
  })
})
