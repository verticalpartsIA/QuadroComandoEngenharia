import type { Estado, Ligacao } from './tipos.ts'

export interface Passo {
  de: number
  para: number
  ligacao: Ligacao
  /** Contato que não fecha no estado escolhido: o caminho para aqui. */
  aberto: boolean
  filhos: Passo[]
}

/**
 * Árvore de tudo o que se alcança a partir de um borne. Em largura, para o ramo direto não aparecer enterrado
 * dentro de um laço. Cada ligação entra uma vez; a ligação não tem sentido.
 */
export function caminhos(origem: number, ligacoes: Ligacao[], estado: Estado): Passo[] {
  const porBorne = new Map<number, Ligacao[]>()
  for (const ligacao of ligacoes) {
    if (ligacao.situacao === 'arquivada') continue
    for (const borne of [ligacao.borne_a, ligacao.borne_b]) {
      const lista = porBorne.get(borne)
      if (lista) lista.push(ligacao)
      else porBorne.set(borne, [ligacao])
    }
  }

  const raiz: Passo[] = []
  const usadas = new Set<number>()
  // Só entra aqui o borne alcançado por trecho fechado: quem foi visto por um contato aberto ainda pode ser
  // alcançado por outro caminho, e então os ramos dele têm de aparecer.
  const alcancados = new Set([origem])
  const fila = [{ borne: origem, filhos: raiz }]
  // A fila cresce durante o laço; o for...of percorre também o que for acrescentado.
  for (const { borne, filhos } of fila) {
    for (const ligacao of porBorne.get(borne) ?? []) {
      if (usadas.has(ligacao.id)) continue
      usadas.add(ligacao.id)
      const para = ligacao.borne_a === borne ? ligacao.borne_b : ligacao.borne_a
      const aberto = ligacao.tipo === 'contato' && !ligacao.fechado_em.includes(estado)
      const passo: Passo = { de: borne, para, ligacao, aberto, filhos: [] }
      filhos.push(passo)
      if (!aberto && !alcancados.has(para)) {
        alcancados.add(para)
        fila.push({ borne: para, filhos: passo.filhos })
      }
    }
  }
  return raiz
}

export interface Resposta {
  diretos: Passo[]
  passos: Passo[]
  /** Bornes do caminho que têm ligação não liberada. */
  incompletos: number[]
  semLiberacao: boolean
}

export function montarResposta(
  origem: number,
  ligacoes: Ligacao[],
  ocultos: ReadonlySet<number>,
  estado: Estado,
): Resposta {
  const passos = caminhos(origem, ligacoes, estado)
  const noCaminho = new Set([origem])
  const fila = [...passos]
  for (const passo of fila) {
    if (!passo.aberto) noCaminho.add(passo.para)
    fila.push(...passo.filhos)
  }
  return {
    diretos: passos.filter((p) => p.ligacao.tipo !== 'contato'),
    passos,
    incompletos: [...noCaminho].filter((borne) => ocultos.has(borne)),
    semLiberacao: passos.length === 0 && ocultos.has(origem),
  }
}

/** Cada ramo da árvore como uma linha da origem até a ponta, para o diagrama "de → para". */
export function ramos(passos: Passo[]): Passo[][] {
  return passos.flatMap((p) => (p.filhos.length ? ramos(p.filhos).map((r) => [p, ...r]) : [[p]]))
}
