// Encerrar uma obra sem perder em silêncio o que não foi salvo. Dados inventados (o repositório é público).
import { describe, expect, it } from './vitest-minimo.ts'
import { encerrar, type PortasEncerramento } from '../src/lib/conexoes/encerramento.ts'

/** Um salvamento falso: `grava` diz se a gravação resolve a pendência. */
function montar(opcoes: Partial<{ pendente: boolean; grava: boolean; trava: boolean; confirma: boolean;
  aqui: boolean; banco: boolean }> = {}) {
  const o = { pendente: false, grava: true, trava: false, confirma: true, aqui: true, banco: true, ...opcoes }
  const passos: string[] = []
  let pendente = o.pendente
  const portas: PortasEncerramento = {
    salvamento: {
      haPendente: () => pendente,
      gravarTudo: () => {
        passos.push('gravar')
        if (o.trava) return new Promise<boolean>(() => {})
        return Promise.resolve().then(() => {
          if (o.grava) pendente = false
          return !pendente
        })
      },
    },
    esperar: () => new Promise((ok) => setTimeout(ok, 0)),
    aindaAqui: () => o.aqui,
    confirmar: (sobrou) => {
      passos.push(sobrou ? 'confirmar com pendência' : 'confirmar')
      return o.confirma
    },
    mudar: async () => {
      passos.push('encerrar')
      return o.banco
    },
  }
  return { portas, passos }
}

describe('encerrar', () => {
  it('sem pendência: confirma e encerra', async () => {
    const { portas, passos } = montar()
    expect(await encerrar(portas)).toBe('encerrada')
    expect(passos).toEqual(['confirmar', 'encerrar'])
  })

  it('com pendência, grava antes de perguntar e de encerrar', async () => {
    const { portas, passos } = montar({ pendente: true })
    expect(await encerrar(portas)).toBe('encerrada')
    expect(passos).toEqual(['gravar', 'confirmar', 'encerrar'])
  })

  it('se não deu para gravar, a pergunta diz que há pendência; "não" deixa a obra aberta', async () => {
    const { portas, passos } = montar({ pendente: true, grava: false, confirma: false })
    expect(await encerrar(portas)).toBe('cancelada')
    expect(passos).toEqual(['gravar', 'confirmar com pendência'])
  })

  it('gravação que não responde não trava o encerramento, mas conta como pendência', async () => {
    const { portas, passos } = montar({ pendente: true, trava: true, confirma: false })
    expect(await encerrar(portas)).toBe('cancelada')
    expect(passos).toEqual(['gravar', 'confirmar com pendência'])
  })

  it('se a pessoa saiu da obra durante a espera, nada é perguntado nem encerrado', async () => {
    const { portas, passos } = montar({ pendente: true, aqui: false })
    expect(await encerrar(portas)).toBe('cancelada')
    expect(passos).toEqual(['gravar'])
  })

  it('o banco não confirmou', async () => {
    const { portas } = montar({ banco: false })
    expect(await encerrar(portas)).toBe('falhou')
  })
})
