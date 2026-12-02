// Quais obras ficam guardadas na aba enquanto a tela abre, sai e volta. Dados inventados (o repositório é público).
import { describe, expect, it } from './vitest-minimo.ts'
import type { Linha } from '../src/lib/conexoes/dados.ts'
import { criarRegistro } from '../src/lib/conexoes/registro.ts'
import { criarSalvamento, textoDe, type ResultadoGravacao } from '../src/lib/conexoes/salvamento.ts'

const linha = (obra: number, extra: Partial<Linha> = {}): Linha => ({
  id: obra * 10, obra_id: obra, bloco: 1, ordem: 1, tag: '#AA', rede: 'R', orig: 'AA', borne_orig: '1',
  term_orig: 't', dest: 'BB', borne_dest: '2', term_dest: 't', cor: 'PT', mm2: 1, corte: '10', obs_manual: '',
  perigo: false, alerta: false, montado: false, obs: '', alterada: false, antes: null, retirada: false,
  versao: 1, ...extra,
})

const andar = () => new Promise<void>((ok) => setTimeout(ok, 0))
const falhou: ResultadoGravacao = { tipo: 'falhou' }
const salvo = (obra: number, obs: string): ResultadoGravacao => ({
  tipo: 'salvo', linha: linha(obra, { obs, versao: 2 }),
})

/** Uma aba com banco falso: cada gravação espera o teste responder; a pausa de digitação não passa sozinha. */
function aba() {
  const pedidos: { id: number; valor: unknown; responder: (r: ResultadoGravacao) => Promise<void> }[] = []
  const registro = criarRegistro<string>((_cliente, obraId) =>
    criarSalvamento(obraId, {
      gravar: (id, _versao, campos) =>
        new Promise((resolve) =>
          pedidos.push({
            id,
            valor: 'obs' in campos ? campos.obs : campos.montado,
            responder: async (r) => {
              resolve(r)
              await andar()
            },
          }),
        ),
      reler: async () => [linha(obraId)],
      agendar: () => () => {},
    }),
  )
  /** O que a tela faz ao abrir a obra: pega o guardado, recebe a leitura e monta. */
  const abrir = (obra: number, usuario = 'conta-a') => {
    const g = registro.obter('cliente', usuario, obra)
    g.salvamento.receber([linha(obra)])
    g.nome = `Obra Teste ${obra}`
    const sair = registro.montar(g)
    return { g, sair }
  }
  return { registro, pedidos, abrir }
}

describe('registro das obras abertas', () => {
  it('montar deixa a obra achável', () => {
    const { registro, abrir } = aba()
    const { g } = abrir(1)
    expect(registro.salvamentoDe('conta-a', 1) === g.salvamento).toBe(true)
  })

  it('sair sem pendência remove', async () => {
    const { registro, abrir } = aba()
    abrir(1).sair()
    await andar()
    expect(registro.salvamentoDe('conta-a', 1)).toBeUndefined()
  })

  it('montar, desmontar e montar em seguida (StrictMode) mantém a obra registrada', async () => {
    const { registro, abrir } = aba()
    const { g, sair } = abrir(1)
    sair()
    registro.montar(g)
    await andar()
    expect(registro.salvamentoDe('conta-a', 1) === g.salvamento).toBe(true)
    g.salvamento.digitar(10, 'texto')
    expect(registro.haPendente()).toBe(true)
    expect(registro.pendentes('conta-a')).toEqual([{ obraId: 1, nome: 'Obra Teste 1' }])
  })

  it('depois das duas montagens do StrictMode, a saída de verdade ainda remove', async () => {
    const { registro, abrir } = aba()
    const { g, sair } = abrir(1)
    sair()
    const sairDeVez = registro.montar(g)
    await andar()
    sairDeVez()
    await andar()
    expect(registro.salvamentoDe('conta-a', 1)).toBeUndefined()
  })

  it('voltar à obra durante uma gravação lenta: o fim atrasado dela não tira o registro', async () => {
    const { registro, pedidos, abrir } = aba()
    const primeira = abrir(1)
    primeira.g.salvamento.digitar(10, 'lento')
    primeira.sair()
    await andar()
    const volta = abrir(1)
    expect(volta.g === primeira.g).toBe(true)
    await pedidos[0].responder(salvo(1, 'lento'))
    expect(registro.salvamentoDe('conta-a', 1) === volta.g.salvamento).toBe(true)
    volta.g.salvamento.digitar(10, 'depois')
    expect(registro.haPendente()).toBe(true)
  })

  it('gravação que falha depois de sair mantém o texto ao alcance e ao reabrir', async () => {
    const { registro, pedidos, abrir } = aba()
    const { g, sair } = abrir(1)
    g.salvamento.digitar(10, 'não pode sumir')
    sair()
    await andar()
    await pedidos[0].responder(falhou)
    expect(registro.pendentes('conta-a')).toEqual([{ obraId: 1, nome: 'Obra Teste 1' }])
    expect(textoDe(abrir(1).g.salvamento.estados().get(10)!)).toBe('não pode sumir')
  })

  it('trocar de obra, depois das duas montagens, acha a obra aberta, grava antes e sabe do que sobrou', async () => {
    const { registro, pedidos, abrir } = aba()
    const { g, sair } = abrir(1)
    sair()
    registro.montar(g)
    await andar()
    g.salvamento.digitar(10, 'antes de trocar')
    // é o que a troca de obra faz
    const atual = registro.salvamentoDe('conta-a', 1)
    expect(atual === g.salvamento).toBe(true)
    const gravando = atual!.gravarTudo()
    await andar()
    expect(pedidos.map((p) => p.valor)).toEqual(['antes de trocar'])
    await pedidos[0].responder(falhou)
    expect(await gravando).toBe(false)
    expect(atual!.haPendente()).toBe(true)
  })

  it('outra conta descarta o que a anterior deixou, e a saída atrasada da tela não traz de volta', async () => {
    const { registro, pedidos, abrir } = aba()
    const { g, sair } = abrir(1)
    g.salvamento.digitar(10, 'da conta A')
    registro.trocarConta(null)
    expect(registro.haPendente()).toBe(true)
    registro.trocarConta('conta-b')
    sair()
    await andar()
    expect(registro.haPendente()).toBe(false)
    expect(registro.salvamentoDe('conta-a', 1)).toBeUndefined()
    registro.gravarTodos()
    await andar()
    expect(pedidos.length).toBe(0)
  })

  it('sair da conta com pendência, sem outra entrar, não perde o texto', async () => {
    const { registro, pedidos, abrir } = aba()
    const { g, sair } = abrir(1)
    g.salvamento.digitar(10, 'fica')
    registro.trocarConta(null)
    sair()
    await andar()
    await pedidos[0].responder(falhou)
    registro.trocarConta('conta-a')
    expect(textoDe(abrir(1).g.salvamento.estados().get(10)!)).toBe('fica')
  })

  it('cada obra tem o próprio salvamento, e gravarTodos grava as duas', async () => {
    const { registro, pedidos, abrir } = aba()
    abrir(1).g.salvamento.digitar(10, 'um')
    abrir(2).g.salvamento.digitar(20, 'dois')
    registro.gravarTodos()
    await andar()
    expect(pedidos.map((p) => [p.id, p.valor])).toEqual([[10, 'um'], [20, 'dois']])
  })

  it('gravarTodosEsperar: true quando tudo grava, false quando algo falha (a saída da conta pede confirmação)', async () => {
    const { registro, pedidos, abrir } = aba()
    abrir(1).g.salvamento.digitar(10, 'um')
    abrir(2).g.salvamento.digitar(20, 'dois')
    const ok = registro.gravarTodosEsperar()
    await andar()
    await pedidos[0].responder(salvo(1, 'um'))
    await pedidos[1].responder(falhou)
    expect(await ok).toBe(false)
    expect(registro.haPendente()).toBe(true)
  })

  it('gravarTodosEsperar sem pendência devolve true', async () => {
    const { registro, abrir } = aba()
    abrir(1)
    expect(await registro.gravarTodosEsperar()).toBe(true)
  })
})
