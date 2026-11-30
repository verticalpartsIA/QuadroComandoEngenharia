import type { Borne, Componente, Ligacao } from './tipos.ts'

/** Um trecho lido no sentido em que se segue: de onde sai e aonde chega. */
export interface Trecho {
  de: number
  para: number
  ligacao: Ligacao
}

export interface Grupo {
  /** Componente de destino. */
  componente: number
  /** Ligações que saem do componente consultado e chegam a este destino. */
  itens: Trecho[]
  /** O que continua a partir dos destinos, trecho por trecho. */
  seguintes: Trecho[]
}

export interface Resumo {
  grupos: Grupo[]
  total: number
  /** Bornes do componente sem nenhuma ligação mostrada. */
  semLigacao: number[]
  /** Bornes por onde o resumo passa que têm ligação não liberada. */
  incompletos: number[]
}

/**
 * "De → para" de um componente inteiro, montado só do que está cadastrado. Segue fio, jumper e trilha; contato não,
 * porque depende do estado do elevador (isso fica na tela do borne). Cada ligação entra uma vez.
 */
export function resumoBancada(
  componenteId: number,
  bornes: Borne[],
  componentes: Componente[],
  ligacoes: Ligacao[],
  ocultos: ReadonlySet<number>,
): Resumo {
  const porId = new Map(bornes.map((b) => [b.id, b]))
  const meus = bornes.filter((b) => b.componente_id === componenteId).sort((a, b) => a.par - b.par || a.lado - b.lado)
  const condutoras = ligacoes.filter((l) => l.situacao !== 'arquivada' && l.tipo !== 'contato')
  const usadas = new Set<number>()
  const alcancados = new Set(meus.map((b) => b.id))

  const sairDe = (borne: number): Trecho[] => {
    const trechos: Trecho[] = []
    for (const l of condutoras) {
      if (usadas.has(l.id) || (l.borne_a !== borne && l.borne_b !== borne)) continue
      usadas.add(l.id)
      const para = l.borne_a === borne ? l.borne_b : l.borne_a
      alcancados.add(para)
      trechos.push({ de: borne, para, ligacao: l })
    }
    return trechos
  }

  const grupos: Grupo[] = []
  const diretos = meus.flatMap((b) => sairDe(b.id))
  for (const t of diretos) {
    const destino = porId.get(t.para)?.componente_id ?? 0
    // componente apagado da leitura não pode sumir com o trecho: entra no grupo 0
    let g = grupos.find((x) => x.componente === destino)
    if (!g) grupos.push((g = { componente: componentes.some((c) => c.id === destino) ? destino : 0, itens: [], seguintes: [] }))
    g.itens.push(t)
  }
  for (const g of grupos) {
    const fila = g.itens.map((t) => t.para)
    for (let i = 0; i < fila.length; i++) {
      for (const t of sairDe(fila[i])) {
        g.seguintes.push(t)
        fila.push(t.para)
      }
    }
  }

  const ligados = new Set(diretos.flatMap((t) => [t.de, t.para]))
  return {
    grupos,
    total: diretos.length,
    semLigacao: meus.filter((b) => !ligados.has(b.id)).map((b) => b.id),
    incompletos: [...alcancados].filter((b) => ocultos.has(b)),
  }
}
