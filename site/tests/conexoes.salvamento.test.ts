// Estado de gravação de cada linha da tela de conexões. Todos os dados aqui são inventados (o repositório é público).
import { describe, expect, it } from './vitest-minimo.ts'
import type { Linha } from '../src/lib/conexoes/dados.ts'
import {
  criarSalvamento, PAUSA_MS, situacaoDe, textoDe, type ResultadoGravacao,
} from '../src/lib/conexoes/salvamento.ts'

const linha = (extra: Partial<Linha> = {}): Linha => ({
  id: 1, obra_id: 7, bloco: 1, ordem: 1, tag: '#AA', rede: 'R', orig: 'AA', borne_orig: '1', term_orig: 't',
  dest: 'BB', borne_dest: '2', term_dest: 't', cor: 'PT', mm2: 1, corte: '10', obs_manual: '', perigo: false,
  alerta: false, montado: false, obs: '', alterada: false, antes: null, retirada: false, versao: 1, ...extra,
})

interface Pedido {
  id: number
  versao: number
  campos: { montado: boolean } | { obs: string }
  responder: (r: ResultadoGravacao) => Promise<void>
}

/** Deixa as promessas pendentes andarem. */
const andar = () => new Promise<void>((ok) => setTimeout(ok, 0))

/** Banco falso: cada gravação fica esperando o teste responder; o relógio só anda quando o teste manda. */
function montar(inicial: Linha[] = [linha()]) {
  const pedidos: Pedido[] = []
  const relogio: { fn: () => void; ms: number; cancelado: boolean }[] = []
  const banco = { linhas: inicial, relerFalha: false }
  const s = criarSalvamento(7, {
    gravar: (id, versao, campos) =>
      new Promise((resolve) => {
        pedidos.push({
          id, versao, campos,
          responder: async (r) => {
            resolve(r)
            await andar()
          },
        })
      }),
    reler: async () => {
      if (banco.relerFalha) throw new Error('rede')
      return banco.linhas
    },
    agendar: (fn, ms) => {
      const t = { fn, ms, cancelado: false }
      relogio.push(t)
      return () => {
        t.cancelado = true
      }
    },
  })
  s.receber(inicial)
  const passarTempo = async () => {
    for (const t of relogio.splice(0)) if (!t.cancelado) t.fn()
    await andar()
  }
  const e = (id = 1) => s.estados().get(id)!
  return { s, e, pedidos, relogio, banco, passarTempo }
}

const salvo = (extra: Partial<Linha>): ResultadoGravacao => ({ tipo: 'salvo', linha: linha(extra) })
const conflito: ResultadoGravacao = { tipo: 'conflito' }
const falhou: ResultadoGravacao = { tipo: 'falhou' }

describe('fila por linha', () => {
  it('a segunda gravação usa a versão que a primeira devolveu', async () => {
    const { s, e, pedidos } = montar()
    s.digitar(1, 'nota')
    s.gravarObs(1)
    s.marcar(1, true)
    await andar()
    expect(pedidos.length).toBe(1)
    expect(pedidos[0].versao).toBe(1)
    await pedidos[0].responder(salvo({ obs: 'nota', versao: 2 }))
    expect(pedidos.length).toBe(2)
    expect(pedidos[1].versao).toBe(2)
    expect(pedidos[1].campos).toEqual({ montado: true })
    expect(situacaoDe(e())).toBe('salvando')
    await pedidos[1].responder(salvo({ obs: 'nota', montado: true, versao: 3 }))
    expect(situacaoDe(e())).toBe('salvo')
    expect(e().banco.montado).toBe(true)
    expect(s.haPendente()).toBe(false)
  })

  it('o ✓ mostra o valor do banco enquanto grava, e não aceita outro clique', async () => {
    const { s, e, pedidos } = montar()
    s.marcar(1, true)
    await andar()
    expect(e().banco.montado).toBe(false)
    expect(situacaoDe(e())).toBe('salvando')
    s.marcar(1, false)
    await andar()
    expect(pedidos.length).toBe(1)
    expect(e().marca?.valor).toBe(true)
  })

  it('linhas diferentes gravam sem esperar uma pela outra, cada uma com o próprio texto', async () => {
    const { s, pedidos } = montar([linha(), linha({ id: 2, tag: '#BB', versao: 5 })])
    s.digitar(1, 'um')
    s.digitar(2, 'dois')
    s.gravarObs(1)
    s.gravarObs(2)
    await andar()
    expect(pedidos.map((p) => [p.id, p.versao, p.campos])).toEqual([[1, 1, { obs: 'um' }], [2, 5, { obs: 'dois' }]])
  })

  it('não aceita linha de outra obra', () => {
    const { s } = montar()
    s.receber([linha({ id: 99, obra_id: 8 })])
    expect([...s.estados().keys()]).toEqual([1])
  })
})

describe('observação', () => {
  it('grava 1,5 s depois da última tecla, uma vez só', async () => {
    const { s, e, pedidos, relogio, passarTempo } = montar()
    s.digitar(1, 'a')
    s.digitar(1, 'ab')
    expect(relogio.filter((t) => !t.cancelado).map((t) => t.ms)).toEqual([PAUSA_MS])
    expect(PAUSA_MS).toBe(1500)
    expect(pedidos.length).toBe(0)
    expect(situacaoDe(e())).toBe('parado')
    await passarTempo()
    expect(pedidos.map((p) => p.campos)).toEqual([{ obs: 'ab' }])
  })

  it('texto igual ao do banco não é rascunho', () => {
    const { s, e } = montar([linha({ obs: 'x' })])
    s.digitar(1, 'xy')
    expect(s.haPendente()).toBe(true)
    s.digitar(1, 'x')
    expect(e().rascunho).toBe(null)
    expect(s.haPendente()).toBe(false)
  })

  it('o que foi digitado durante a gravação continua no campo e é gravado depois, sem parecer salvo', async () => {
    const { s, e, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    s.digitar(1, 'ab')
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    expect(textoDe(e())).toBe('ab')
    expect(situacaoDe(e())).toBe('parado')
    await passarTempo()
    expect([pedidos[1].versao, pedidos[1].campos]).toEqual([2, { obs: 'ab' }])
  })

  it('voltar ao texto antigo durante a gravação grava de novo o texto antigo', async () => {
    const { s, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    s.digitar(1, '')
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    await passarTempo()
    expect(pedidos[1].campos).toEqual({ obs: '' })
  })
})

describe('falha', () => {
  it('mantém o rascunho e o valor do banco; tentar de novo grava', async () => {
    const { s, e, pedidos } = montar([linha({ obs: 'antes' })])
    s.digitar(1, 'meu texto')
    s.gravarObs(1)
    await andar()
    await pedidos[0].responder(falhou)
    expect(situacaoDe(e())).toBe('falhou')
    expect(textoDe(e())).toBe('meu texto')
    expect(e().banco.obs).toBe('antes')
    expect(s.haPendente()).toBe(true)
    // não fica tentando sozinho
    expect(pedidos.length).toBe(1)
    s.tentarDeNovo(1)
    await andar()
    await pedidos[1].responder(salvo({ obs: 'meu texto', versao: 2 }))
    expect(situacaoDe(e())).toBe('salvo')
    expect(s.haPendente()).toBe(false)
  })

  it('marcação que falhou não fica marcada e pode ser tentada de novo', async () => {
    const { s, e, pedidos } = montar()
    s.marcar(1, true)
    await andar()
    await pedidos[0].responder(falhou)
    expect(e().banco.montado).toBe(false)
    expect(situacaoDe(e())).toBe('falhou')
    expect(s.haPendente()).toBe(true)
    s.tentarDeNovo(1)
    await andar()
    expect([pedidos[1].versao, pedidos[1].campos]).toEqual([1, { montado: true }])
  })

  it('gravação que lança também é falha', async () => {
    const s = criarSalvamento(7, {
      gravar: async () => {
        throw new Error('rede')
      },
      reler: async () => [],
    })
    s.receber([linha()])
    s.marcar(1, true)
    await andar()
    expect(situacaoDe(s.estados().get(1)!)).toBe('falhou')
  })

  it('falha numa marcação não aparece como salvo só porque a observação foi salva depois', async () => {
    const { s, e, pedidos } = montar()
    s.marcar(1, true)
    await andar()
    await pedidos[0].responder(falhou)
    s.digitar(1, 'nota')
    s.gravarObs(1)
    await andar()
    await pedidos[1].responder(salvo({ obs: 'nota', versao: 2 }))
    expect(situacaoDe(e())).toBe('falhou')
    expect(e().banco.montado).toBe(false)
  })

  it('apagar o que foi digitado depois de uma falha não descarta: o banco pode ter gravado', async () => {
    const { s, e, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    await pedidos[0].responder(falhou)
    s.digitar(1, '')
    expect(e().rascunho).toBe('')
    await passarTempo()
    expect([pedidos[1].versao, pedidos[1].campos]).toEqual([1, { obs: '' }])
  })
})

describe('conflito', () => {
  it('guarda o texto do banco e o rascunho, sem gravar por cima até a pessoa escolher', async () => {
    const { s, e, pedidos, banco, passarTempo } = montar()
    s.digitar(1, 'meu')
    s.gravarObs(1)
    await andar()
    banco.linhas = [linha({ obs: 'de outra pessoa', versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(situacaoDe(e())).toBe('conflito')
    expect(e().banco.obs).toBe('de outra pessoa')
    expect(textoDe(e())).toBe('meu')
    s.digitar(1, 'meu texto')
    s.gravarObs(1)
    await passarTempo()
    await s.gravarTudo()
    expect(pedidos.length).toBe(1)
    s.escolherMeu(1)
    await andar()
    expect([pedidos[1].versao, pedidos[1].campos]).toEqual([2, { obs: 'meu texto' }])
  })

  it('escolher o texto do banco descarta o rascunho', async () => {
    const { s, e, pedidos, banco } = montar()
    s.digitar(1, 'meu')
    s.gravarObs(1)
    await andar()
    banco.linhas = [linha({ obs: 'dela', versao: 2 })]
    await pedidos[0].responder(conflito)
    s.usarBanco(1)
    expect(textoDe(e())).toBe('dela')
    expect(s.haPendente()).toBe(false)
    expect(pedidos.length).toBe(1)
  })

  it('linha mudada sem mudar a observação também espera a escolha', async () => {
    const { s, e, pedidos, banco } = montar()
    s.digitar(1, 'meu')
    s.gravarObs(1)
    await andar()
    banco.linhas = [linha({ montado: true, versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(situacaoDe(e())).toBe('conflito')
    expect(pedidos.length).toBe(1)
  })

  it('resposta perdida: se o banco já tem o texto, está salvo', async () => {
    const { s, e, pedidos, banco } = montar()
    s.digitar(1, 'meu')
    s.gravarObs(1)
    await andar()
    banco.linhas = [linha({ obs: 'meu', versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(situacaoDe(e())).toBe('salvo')
    expect(s.haPendente()).toBe(false)
  })

  it('resposta perdida: se o banco já tem a marcação, está salvo', async () => {
    const { s, e, pedidos, banco } = montar()
    s.marcar(1, true)
    await andar()
    banco.linhas = [linha({ montado: true, versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(situacaoDe(e())).toBe('salvo')
    expect(e().banco.montado).toBe(true)
    expect(s.haPendente()).toBe(false)
  })

  it('marcação em linha que mudou não é repetida sozinha: avisa e mostra a linha atual', async () => {
    const { s, e, pedidos, banco } = montar()
    s.marcar(1, true)
    await andar()
    banco.linhas = [linha({ dest: 'CC', alterada: true, versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(pedidos.length).toBe(1)
    expect(e().banco.dest).toBe('CC')
    expect(e().banco.montado).toBe(false)
    expect(e().marca).toBe(null)
    expect(e().marcaRecusada).toBe(true)
    expect(situacaoDe(e())).toBe('conflito')
    s.dispensarAviso(1)
    expect(situacaoDe(e())).toBe('parado')
  })

  it('se a releitura do conflito falhar, é falha e o rascunho fica', async () => {
    const { s, e, pedidos, banco } = montar()
    s.digitar(1, 'meu')
    s.gravarObs(1)
    await andar()
    banco.relerFalha = true
    await pedidos[0].responder(conflito)
    expect(situacaoDe(e())).toBe('falhou')
    expect(textoDe(e())).toBe('meu')
  })
})

describe('releitura', () => {
  it('atualiza o banco sem apagar o rascunho', async () => {
    const { s, e, pedidos, passarTempo } = montar()
    s.digitar(1, 'meu')
    s.receber([linha({ montado: true, versao: 2 })])
    expect(e().banco.montado).toBe(true)
    expect(textoDe(e())).toBe('meu')
    await passarTempo()
    // a observação não mudou no banco: grava com a versão lida
    expect(pedidos[0].versao).toBe(2)
  })

  it('observação mudada por outra pessoa vira conflito, e nada é gravado por cima', async () => {
    const { s, e, pedidos, passarTempo } = montar()
    s.digitar(1, 'meu')
    s.receber([linha({ obs: 'dela', versao: 2 })])
    await passarTempo()
    expect(situacaoDe(e())).toBe('conflito')
    expect(textoDe(e())).toBe('meu')
    expect(pedidos.length).toBe(0)
  })

  it('resposta antiga, que chega depois, não volta a linha para trás', () => {
    const { s, e } = montar([linha({ versao: 3, montado: false })])
    s.receber([linha({ versao: 2, montado: true })])
    expect(e().banco.montado).toBe(false)
    expect(e().banco.versao).toBe(3)
  })

  it('releitura com o próprio texto, antes de a gravação responder, não é conflito', async () => {
    const { s, e, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    s.digitar(1, 'ab')
    s.receber([linha({ obs: 'a', versao: 2 })])
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    expect(situacaoDe(e())).toBe('parado')
    await passarTempo()
    expect([pedidos[1].versao, pedidos[1].campos]).toEqual([2, { obs: 'ab' }])
  })

  it('linha mudada por outro durante a minha gravação: a resposta atrasada não esconde o conflito', async () => {
    const { s, e, pedidos } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    s.digitar(1, 'ab')
    s.receber([linha({ obs: 'dela', versao: 3 })])
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    expect(e().banco.versao).toBe(3)
    expect(situacaoDe(e())).toBe('conflito')
  })

  it('marcação que falhou numa linha que depois mudou é abandonada, com aviso', async () => {
    const { s, e, pedidos } = montar()
    s.marcar(1, true)
    await andar()
    await pedidos[0].responder(falhou)
    s.receber([linha({ dest: 'CC', versao: 2 })])
    expect(e().marca).toBe(null)
    expect(e().marcaRecusada).toBe(true)
    s.tentarDeNovo(1)
    await andar()
    expect(pedidos.length).toBe(1)
  })

  it('falha em que o banco gravou: a releitura mostra salvo', async () => {
    const { s, e, pedidos } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    await pedidos[0].responder(falhou)
    s.receber([linha({ obs: 'a', versao: 2 })])
    expect(situacaoDe(e())).toBe('salvo')
    expect(s.haPendente()).toBe(false)
  })

  it('marcação à espera na fila não segue para uma linha que mudou', async () => {
    const { s, e, pedidos, banco } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    s.marcar(1, true)
    await andar()
    banco.linhas = [linha({ dest: 'CC', versao: 2 })]
    await pedidos[0].responder(conflito)
    expect(pedidos.length).toBe(1)
    expect(e().marcaRecusada).toBe(true)
    expect(e().banco.montado).toBe(false)
  })

  it('"Salvo" some quando a linha muda depois', async () => {
    const { s, e, pedidos } = montar()
    s.marcar(1, true)
    await andar()
    await pedidos[0].responder(salvo({ montado: true, versao: 2 }))
    s.receber([linha({ montado: false, alterada: true, versao: 3 })])
    expect(situacaoDe(e())).toBe('parado')
  })
})

describe('pendências', () => {
  it('rascunho, gravação em andamento e falha contam como pendentes', async () => {
    const { s, pedidos } = montar()
    expect(s.haPendente()).toBe(false)
    s.digitar(1, 'a')
    expect(s.haPendente()).toBe(true)
    s.gravarObs(1)
    await andar()
    expect(s.haPendente()).toBe(true)
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    expect(s.haPendente()).toBe(false)
  })

  it('gravarTudo grava antes da pausa e só responde quando termina', async () => {
    const { s, pedidos } = montar()
    s.digitar(1, 'a')
    let resposta: boolean | null = null
    const espera = s.gravarTudo().then((r) => (resposta = r))
    await andar()
    expect(pedidos.length).toBe(1)
    expect(resposta).toBe(null)
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    await espera
    expect(resposta).toBe(true)
  })

  it('gravarTudo diz que sobrou pendência quando a gravação falha', async () => {
    const { s, pedidos } = montar()
    s.digitar(1, 'a')
    const espera = s.gravarTudo()
    await andar()
    await pedidos[0].responder(falhou)
    expect(await espera).toBe(false)
  })

  it('descartar cancela a gravação agendada', async () => {
    const { s, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.descartar()
    await passarTempo()
    expect(pedidos.length).toBe(0)
  })

  it('avisa quem acompanha a cada mudança, com um mapa novo', () => {
    const { s } = montar()
    let vezes = 0
    const antes = s.estados()
    const parar = s.assinar(() => vezes++)
    s.digitar(1, 'a')
    expect(vezes > 0).toBe(true)
    expect(s.estados() !== antes).toBe(true)
    parar()
    const atual = vezes
    s.digitar(1, 'ab')
    expect(vezes).toBe(atual)
  })
})

describe('descartar o que não foi salvo de uma linha', () => {
  it('apaga texto e marcação que falharam, sem gravar mais nada, e só daquela linha', async () => {
    const { s, e, pedidos, passarTempo } = montar([linha(), linha({ id: 2, tag: '#BB' })])
    s.digitar(1, 'a')
    s.gravarObs(1)
    s.marcar(1, true)
    await andar()
    await pedidos[0].responder(falhou)
    await pedidos[1].responder(falhou)
    s.digitar(2, 'fica')
    s.descartarPendente(1)
    expect(textoDe(e())).toBe('')
    expect(situacaoDe(e())).toBe('parado')
    expect(e().marca).toBeNull()
    expect(textoDe(e(2))).toBe('fica')
    s.tentarDeNovo(1)
    await andar()
    expect(pedidos.length).toBe(2)
    await passarTempo()
    expect(pedidos.length).toBe(3)
    expect(pedidos[2].id).toBe(2)
  })

  it('cancela a pausa agendada: o texto descartado não é gravado depois', async () => {
    const { s, pedidos, passarTempo } = montar()
    s.digitar(1, 'a')
    s.descartarPendente(1)
    await passarTempo()
    expect(pedidos.length).toBe(0)
    expect(s.haPendente()).toBe(false)
  })

  it('apaga o conflito e a marcação recusada, ficando com o que está no banco', async () => {
    const { s, e, pedidos } = montar()
    s.digitar(1, 'meu')
    s.marcar(1, true)
    s.receber([linha({ obs: 'do outro', versao: 2 })])
    await andar()
    await pedidos[0].responder(falhou)
    expect(situacaoDe(e())).toBe('conflito')
    s.descartarPendente(1)
    expect(textoDe(e())).toBe('do outro')
    expect(e().marcaRecusada).toBe(false)
    expect(situacaoDe(e())).toBe('parado')
    expect(s.haPendente()).toBe(false)
  })

  it('com gravação em andamento não descarta: a resposta ainda pode confirmar', async () => {
    const { s, e, pedidos } = montar()
    s.digitar(1, 'a')
    s.gravarObs(1)
    await andar()
    s.descartarPendente(1)
    expect(textoDe(e())).toBe('a')
    await pedidos[0].responder(salvo({ obs: 'a', versao: 2 }))
    expect(situacaoDe(e())).toBe('salvo')
  })
})
