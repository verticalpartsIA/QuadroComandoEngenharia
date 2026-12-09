import type { Observacao, Pedido } from './tipos.ts'

const CHAVE = 'vp-quadro-v1'
const CHEIO = 'O armazenamento está cheio. Exporte os pedidos ou apague os de teste.'

type Armazem = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Estado = { pedidos: Pedido[]; observacoes: Observacao[] }

export interface QuadroStore {
  listar(): Pedido[]
  salvar(p: Pedido): void
  remover(id: string): void
  observacoes(): Observacao[]
  registrar(o: Observacao): void
  reiniciar(): void
}

function armazemPadrao(): Armazem | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const vazio = (): Estado => ({ pedidos: [], observacoes: [] })

const ehCheio = (erro: unknown) =>
  erro instanceof Error && (erro.name === 'QuotaExceededError' || erro.name === 'NS_ERROR_DOM_QUOTA_REACHED')

export function criarStore(armazem: Armazem | null = armazemPadrao()): QuadroStore {
  let memoria: Estado = vazio()
  let emMemoria = armazem === null

  function ler(): Estado {
    if (emMemoria || !armazem) return memoria
    try {
      const texto = armazem.getItem(CHAVE)
      if (!texto) return vazio()
      const dados = JSON.parse(texto) as Partial<Estado>
      return {
        pedidos: Array.isArray(dados.pedidos) ? dados.pedidos : [],
        observacoes: Array.isArray(dados.observacoes) ? dados.observacoes : []
      }
    } catch (erro) {
      if (erro instanceof SyntaxError) return vazio() // conteúdo corrompido: recomeça vazio
      emMemoria = true // armazém bloqueado: segue só em memória
      return memoria
    }
  }

  function gravar(estado: Estado) {
    memoria = estado
    if (emMemoria || !armazem) return
    try {
      armazem.setItem(CHAVE, JSON.stringify(estado))
    } catch (erro) {
      if (ehCheio(erro)) throw new Error(CHEIO)
      emMemoria = true
    }
  }

  return {
    listar: () => ler().pedidos,
    salvar(p) {
      const estado = ler()
      const existe = estado.pedidos.some(x => x.id === p.id)
      gravar({ ...estado, pedidos: existe ? estado.pedidos.map(x => (x.id === p.id ? p : x)) : [...estado.pedidos, p] })
    },
    remover(id) {
      const estado = ler()
      gravar({ ...estado, pedidos: estado.pedidos.filter(x => x.id !== id) })
    },
    observacoes: () => ler().observacoes,
    registrar(o) {
      const estado = ler()
      gravar({ ...estado, observacoes: [...estado.observacoes, o] })
    },
    reiniciar() {
      memoria = vazio()
      if (emMemoria || !armazem) return
      try { armazem.removeItem(CHAVE) } catch { emMemoria = true }
    }
  }
}

/** O pedido como está gravado agora; `aberto` só serve de reserva. Evita reabrir uma versão velha ao trocar de aba. */
export function pedidoGravado(store: QuadroStore, aberto: Pedido): Pedido {
  return store.listar().find(p => p.id === aberto.id) ?? aberto
}
