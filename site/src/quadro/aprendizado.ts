import type { ItemCatalogo, Observacao, Revisao } from './tipos.ts'

export type Mudanca =
  | { itemId: string; campo: 'descricao' | 'codigoPeca' | 'quantidade' | 'tag'; valor: string | number }
  | { itemId: string; remover: true }
  | { adicionar: ItemCatalogo }

export function avisos(obs: Observacao[], limite = 3): { itemId: string; total: number }[] {
  const contagem = new Map<string, number>()
  for (const o of obs) if (o.itemId !== null) contagem.set(o.itemId, (contagem.get(o.itemId) ?? 0) + 1)
  return [...contagem].filter(([, total]) => total >= limite).map(([itemId, total]) => ({ itemId, total }))
}

export function promoverRevisao(r: Revisao, mudancas: Mudanca[], agora: () => string = () => new Date().toISOString()): Revisao {
  let itens: ItemCatalogo[] = structuredClone(r.itens)
  for (const mudanca of mudancas) {
    if ('adicionar' in mudanca) {
      itens.push(structuredClone(mudanca.adicionar))
      continue
    }
    if (!itens.some(i => i.id === mudanca.itemId)) throw new Error(`Item não encontrado na revisão: ${mudanca.itemId}.`)
    if ('remover' in mudanca) {
      itens = itens.filter(i => i.id !== mudanca.itemId)
    } else {
      itens = itens.map(i => (i.id === mudanca.itemId ? { ...i, [mudanca.campo]: mudanca.valor } : i))
    }
  }
  return { ...structuredClone(r), revisao: r.revisao + 1, publicadaEm: agora(), itens }
}

export const exportarRevisao = (r: Revisao): string => JSON.stringify(r, null, 2) + '\n'
