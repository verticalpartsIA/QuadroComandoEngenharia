// O que está salvo, o que falta salvar e o que deu errado em cada linha de uma obra. Sem tela e sem banco: a
// gravação e a releitura vêm de fora. Tudo é guardado pelo id da linha, nunca pela posição.
import type { Linha } from './dados.ts'

/** Tempo sem digitar até a observação ser gravada. */
export const PAUSA_MS = 1500

export type Situacao = 'parado' | 'salvando' | 'salvo' | 'falhou' | 'conflito'

export type ResultadoGravacao = { tipo: 'salvo'; linha: Linha } | { tipo: 'conflito' } | { tipo: 'falhou' }

export interface Portas {
  /** Grava só sobre a versão informada (gravarLinha). */
  gravar: (id: number, versao: number, campos: { montado: boolean } | { obs: string }) => Promise<ResultadoGravacao>
  /** As linhas da obra como estão no banco agora. */
  reler: () => Promise<Linha[]>
  /** Devolve como cancelar. Trocável para os testes. */
  agendar?: (fn: () => void, ms: number) => () => void
}

export interface EstadoLinha {
  /** Como a linha está no banco, até onde se sabe. É o que o ✓ mostra. */
  banco: Linha
  /** Texto da observação ainda não confirmado no banco; null quando não há. */
  rascunho: string | null
  /** A observação do banco sobre a qual o rascunho foi escrito. */
  base: string
  /** O rascunho está na fila para ser gravado. */
  querGravar: boolean
  /** O banco tem outro texto, ou a linha mudou: nada se grava até a pessoa escolher. */
  conflito: boolean
  falhaObs: boolean
  /** Marcação pedida e ainda não confirmada. `versao` é a da linha que a pessoa viu ao clicar. */
  marca: { valor: boolean; versao: number; falhou: boolean } | null
  /** A marcação não foi gravada porque a linha mudou. */
  marcaRecusada: boolean
  gravando: 'obs' | 'marca' | null
  /** A última gravação pedida aqui está confirmada e a linha não mudou desde então. */
  salvo: boolean
}

export const textoDe = (e: EstadoLinha) => e.rascunho ?? e.banco.obs

/** Há algo que a pessoa pediu e não está confirmado no banco. */
export const pendente = (e: EstadoLinha) => e.rascunho !== null || e.marca !== null || e.gravando !== null

export function situacaoDe(e: EstadoLinha): Situacao {
  // o pior vem primeiro: "salvo" nunca esconde outra coisa que não foi gravada
  if (e.conflito || e.marcaRecusada) return 'conflito'
  if (e.falhaObs || e.marca?.falhou) return 'falhou'
  if (e.gravando || e.marca || e.querGravar) return 'salvando'
  return e.salvo && e.rascunho === null ? 'salvo' : 'parado'
}

const nova = (banco: Linha): EstadoLinha => ({
  banco, rascunho: null, base: banco.obs, querGravar: false, conflito: false, falhaObs: false, marca: null,
  marcaRecusada: false, gravando: null, salvo: false,
})

const SEM_RASCUNHO = { rascunho: null, querGravar: false, conflito: false, falhaObs: false } as const

/**
 * A linha do banco mudou e não há gravação em andamento: confere se o que está pendente ainda vale.
 * Só pode ser chamada com uma leitura nova, porque compara o pendente com o banco de agora.
 */
function conferir(e: EstadoLinha): EstadoLinha {
  let r = e
  if (r.marca && r.marca.versao !== r.banco.versao) {
    // se o banco já está como a pessoa pediu, está salvo; senão a marcação não vale para a linha de agora
    const feito = r.banco.montado === r.marca.valor
    r = { ...r, marca: null, salvo: feito, marcaRecusada: !feito }
  }
  if (r.rascunho !== null) {
    if (r.banco.obs === r.rascunho) r = { ...r, ...SEM_RASCUNHO, salvo: true }
    else if (r.banco.obs !== r.base) r = { ...r, conflito: true, querGravar: false, falhaObs: false }
  }
  return r
}

export function criarSalvamento(obraId: number, portas: Portas) {
  const agendar =
    portas.agendar ??
    ((fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms)
      return () => clearTimeout(t)
    })
  let estados: ReadonlyMap<number, EstadoLinha> = new Map()
  const ouvintes = new Set<() => void>()
  const relogios = new Map<number, () => void>()
  const filas = new Map<number, Promise<void>>()
  let descartado = false

  function trocar(novos: Map<number, EstadoLinha>) {
    estados = novos
    for (const ouvinte of ouvintes) ouvinte()
  }
  const ler = (id: number) => estados.get(id)!
  function mudar(id: number, partes: Partial<EstadoLinha>) {
    trocar(new Map(estados).set(id, { ...ler(id), ...partes }))
  }

  function cancelarRelogio(id: number) {
    relogios.get(id)?.()
    relogios.delete(id)
  }

  /** Junta uma leitura do banco, sem apagar o que ainda não foi salvo. */
  function receber(linhas: Linha[]) {
    const novos = new Map(estados)
    let mudou = false
    for (const linha of linhas) {
      if (linha.obra_id !== obraId) continue
      const e = novos.get(linha.id)
      // resposta que chega atrasada não volta a linha para trás
      if (e && linha.versao <= e.banco.versao) continue
      let r = e ? { ...e, banco: linha, salvo: false } : nova(linha)
      // com gravação em andamento, a conferência espera a resposta: a mudança pode ser a própria
      if (e && !r.gravando) r = conferir(r)
      novos.set(linha.id, r)
      mudou = true
    }
    if (mudou) trocar(novos)
  }

  /** Depois de um "conflito": a linha como está agora, ou null se não deu para ler. */
  async function relerLinha(id: number, versaoEnviada: number): Promise<Linha | null> {
    try {
      const linhas = await portas.reler()
      receber(linhas)
      const atual = ler(id).banco
      return atual.versao > versaoEnviada ? atual : null
    } catch {
      return null
    }
  }

  async function enviar(id: number, versao: number, campos: { montado: boolean } | { obs: string }) {
    try {
      return await portas.gravar(id, versao, campos)
    } catch {
      return { tipo: 'falhou' } as const
    }
  }

  async function gravarMarca(id: number) {
    const marca = ler(id).marca!
    mudar(id, { gravando: 'marca', salvo: false })
    const resposta = await enviar(id, marca.versao, { montado: marca.valor })
    if (resposta.tipo === 'salvo') {
      receber([resposta.linha])
      const e = ler(id)
      const atual = e.banco.versao === resposta.linha.versao
      let r: EstadoLinha = { ...e, gravando: null, marca: null, salvo: atual }
      if (!atual) r = conferir(r)
      mudar(id, r)
      return
    }
    // "conflito" com o banco já como a pessoa pediu é a resposta que se perdeu: conferir() trata como salvo
    if (resposta.tipo === 'conflito' && (await relerLinha(id, marca.versao))) {
      mudar(id, conferir({ ...ler(id), gravando: null }))
      return
    }
    const e = ler(id)
    const r: EstadoLinha = { ...e, gravando: null, marca: { ...marca, falhou: true } }
    mudar(id, e.banco.versao !== marca.versao ? conferir(r) : r)
  }

  async function gravarTexto(id: number) {
    const antes = ler(id)
    const enviado = antes.rascunho!
    const versao = antes.banco.versao
    mudar(id, { gravando: 'obs', querGravar: false, falhaObs: false, salvo: false })
    const resposta = await enviar(id, versao, { obs: enviado })

    if (resposta.tipo === 'salvo') {
      receber([resposta.linha])
      const e = ler(id)
      const atual = e.banco.versao === resposta.linha.versao
      // a marcação na fila foi pedida sobre a versão que esta gravação acabou de trocar: segue com a nova
      const marca = e.marca?.versao === versao ? { ...e.marca, versao: resposta.linha.versao } : e.marca
      let r: EstadoLinha = { ...e, gravando: null, marca, base: enviado }
      if (r.rascunho === enviado) r = { ...r, ...SEM_RASCUNHO, salvo: atual }
      if (!atual) r = conferir(r)
      mudar(id, r)
      return
    }

    if (resposta.tipo === 'conflito') {
      const linha = await relerLinha(id, versao)
      if (linha) {
        const e: EstadoLinha = { ...ler(id), gravando: null }
        // o banco já tem o que foi enviado: a resposta é que se perdeu
        if (linha.obs === enviado) {
          const r = { ...e, base: enviado }
          mudar(id, conferir(e.rascunho === enviado ? { ...r, ...SEM_RASCUNHO, salvo: true } : r))
        } else {
          // alguém mudou a linha: mesmo com a observação igual, a pessoa confere antes de gravar
          const r = conferir(e)
          mudar(id, r.rascunho === null ? r : { ...r, conflito: true, querGravar: false })
        }
        return
      }
    }

    const e = ler(id)
    const r: EstadoLinha = { ...e, gravando: null, falhaObs: true }
    mudar(id, e.banco.versao !== versao ? conferir(r) : r)
  }

  /** O que a linha tem para gravar agora. Uma gravação por vez em cada linha. */
  function proxima(id: number) {
    const e = ler(id)
    if (descartado) return null
    if (e.marca && !e.marca.falhou) return gravarMarca
    if (e.querGravar && e.rascunho !== null && !e.conflito) return gravarTexto
    return null
  }

  function andarFila(id: number) {
    if (filas.has(id) || !proxima(id)) return
    const fila = (async () => {
      for (let passo = proxima(id); passo; passo = proxima(id)) await passo(id)
      filas.delete(id)
    })()
    filas.set(id, fila)
  }

  function gravarObs(id: number) {
    cancelarRelogio(id)
    const e = estados.get(id)
    if (!e || e.rascunho === null || e.conflito) return
    mudar(id, { querGravar: true })
    andarFila(id)
  }

  const haPendente = () => [...estados.values()].some(pendente)

  return {
    obraId,
    estados: () => estados,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte)
      return () => {
        ouvintes.delete(ouvinte)
      }
    },
    receber,
    haPendente,
    gravarObs,

    marcar(id: number, valor: boolean) {
      const e = estados.get(id)
      if (!e || e.banco.retirada || e.gravando === 'marca' || (e.marca && !e.marca.falhou)) return
      mudar(id, { marca: { valor, versao: e.banco.versao, falhou: false }, marcaRecusada: false, salvo: false })
      andarFila(id)
    },

    digitar(id: number, texto: string) {
      const e = estados.get(id)
      if (!e) return
      cancelarRelogio(id)
      // voltou ao texto do banco sem nada em dúvida: não há o que salvar. Depois de uma falha não vale, porque o
      // banco pode ter gravado sem a resposta chegar.
      if (texto === e.banco.obs && e.gravando !== 'obs' && !e.falhaObs && !e.conflito) {
        mudar(id, { ...SEM_RASCUNHO, salvo: false })
        return
      }
      mudar(id, { rascunho: texto, base: e.rascunho === null ? e.banco.obs : e.base, querGravar: false, salvo: false })
      if (!e.conflito) relogios.set(id, agendar(() => gravarObs(id), PAUSA_MS))
    },

    tentarDeNovo(id: number) {
      const e = estados.get(id)
      if (!e) return
      if (e.marca?.falhou) mudar(id, { marca: { ...e.marca, falhou: false } })
      if (e.falhaObs) gravarObs(id)
      andarFila(id)
    },

    /** No conflito: gravar o próprio texto, agora sobre a versão que está à vista. */
    escolherMeu(id: number) {
      const e = estados.get(id)
      if (!e?.conflito || e.rascunho === null) return
      if (e.rascunho === e.banco.obs) {
        mudar(id, { ...SEM_RASCUNHO })
        return
      }
      mudar(id, { conflito: false, falhaObs: false, base: e.banco.obs })
      gravarObs(id)
    },

    /** No conflito: ficar com o texto do banco e abandonar o próprio. */
    usarBanco(id: number) {
      if (!estados.get(id)?.conflito) return
      cancelarRelogio(id)
      mudar(id, { ...SEM_RASCUNHO })
    },

    /** Fecha o aviso de marcação recusada, ou desiste de uma marcação que falhou. */
    dispensarAviso(id: number) {
      const e = estados.get(id)
      if (!e) return
      mudar(id, { marcaRecusada: false, marca: e.marca?.falhou ? null : e.marca })
    },

    /**
     * Abandona o texto e a marcação não salvos de uma linha. É a saída de quem não pode mais gravar (obra
     * encerrada). Com gravação em andamento não faz nada: a resposta ainda pode confirmar.
     */
    descartarPendente(id: number) {
      const e = estados.get(id)
      if (!e || e.gravando) return
      cancelarRelogio(id)
      mudar(id, { ...SEM_RASCUNHO, marca: null, marcaRecusada: false, salvo: false })
    },

    /**
     * Grava já os textos à espera e aguarda tudo o que está em andamento. false se sobrou algo sem salvar.
     * Conflito não se grava; marcação que falhou não se repete sozinha.
     */
    async gravarTudo(): Promise<boolean> {
      for (const [id, e] of estados) if (e.rascunho !== null) gravarObs(id)
      while (filas.size) await Promise.all(filas.values())
      return !haPendente()
    },

    /** Para de gravar: cancela as pausas agendadas e a fila. */
    descartar() {
      descartado = true
      for (const id of [...relogios.keys()]) cancelarRelogio(id)
    },
  }
}

export type Salvamento = ReturnType<typeof criarSalvamento>
