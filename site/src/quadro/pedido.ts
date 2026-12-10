import { acharRevisao, chaveVariante } from './catalogo.ts'
import type { Catalogo, ItemCatalogo, ItemPedido, Pedido, Variante } from './tipos.ts'

const agoraPadrao = () => new Date().toISOString()
const normalizar = (texto: string) => texto.trim().toUpperCase()

export type DadosPedido = { numero: string; cliente: string; obra: string; destino: string; variante: Variante; paradas?: number }

export const MINIMO_PARADAS = 2
export const MAXIMO_PARADAS = 30

export function validarParadas(paradas: number): number {
  if (!Number.isInteger(paradas) || paradas < MINIMO_PARADAS || paradas > MAXIMO_PARADAS) {
    throw new Error(`Informe a quantidade de paradas (de ${MINIMO_PARADAS} a ${MAXIMO_PARADAS}).`)
  }
  return paradas
}

const itemNovo = (item: ItemCatalogo): ItemPedido => ({
  itemId: item.id, feito: false, feitoEm: null, observacao: '', etiquetaEditada: { linhas: null, removida: false },
  ...(item.soEtiqueta ? { soEtiqueta: true } : {})
})

export function criarPedido(catalogo: Catalogo, dados: DadosPedido, existentes: Pedido[], agora: () => string = agoraPadrao): Pedido {
  const numero = dados.numero.trim()
  const cliente = dados.cliente.trim()
  const obra = dados.obra.trim()
  const destino = dados.destino.trim()
  if (!numero) throw new Error('Informe o número do pedido.')
  if (!cliente) throw new Error('Informe o cliente.')
  if (!obra) throw new Error('Informe a obra.')
  if (!destino) throw new Error('Informe o destino.')
  if (existentes.some(p => normalizar(p.numero) === normalizar(numero))) {
    throw new Error(`Já existe um pedido com o número ${numero}.`)
  }
  const paradas = dados.paradas === undefined ? undefined : validarParadas(dados.paradas)
  const revisao = acharRevisao(catalogo, dados.variante)
  return {
    id: `pedido-${crypto.randomUUID()}`,
    numero, cliente, obra, destino, ...(paradas === undefined ? {} : { paradas }),
    variante: dados.variante,
    revisao: revisao.revisao,
    chave: chaveVariante(dados.variante),
    criadoEm: agora(),
    itens: revisao.itens.map(itemNovo),
    observacaoGeral: '',
    demo: true
  }
}

function alterarItem(pedido: Pedido, itemId: string, mudanca: (item: Pedido['itens'][number]) => Pedido['itens'][number]): Pedido {
  if (!pedido.itens.some(item => item.itemId === itemId)) throw new Error('Item não encontrado neste pedido.')
  return { ...pedido, itens: pedido.itens.map(item => (item.itemId === itemId ? mudanca(item) : item)) }
}

export function marcarItem(pedido: Pedido, itemId: string, feito: boolean, agora: () => string = agoraPadrao): Pedido {
  return alterarItem(pedido, itemId, item => ({ ...item, feito, feitoEm: feito ? agora() : null }))
}

export function observar(pedido: Pedido, itemId: string | null, texto: string): Pedido {
  const limpo = texto.trim()
  return itemId === null ? { ...pedido, observacaoGeral: limpo } : alterarItem(pedido, itemId, item => ({ ...item, observacao: limpo }))
}

export function progresso(pedido: Pedido): { feitos: number; total: number } {
  const daBancada = pedido.itens.filter(item => !item.soEtiqueta)
  return { feitos: daBancada.filter(item => item.feito).length, total: daBancada.length }
}

export function pendencias(pedido: Pedido, catalogo: Catalogo): string[] {
  const revisao = acharRevisao(catalogo, pedido.variante, pedido.revisao)
  return revisao.itens
    .filter(item => item.codigoPeca === null && item.etiqueta.familia === 'componente')
    .map(item => `${item.tag}: código de peça pendente`)
}

export type ItemQueSai = { tag: string; feito: boolean; editada: boolean; observacao: boolean }
export type Atualizacao = { pedido: Pedido; entram: number; saem: ItemQueSai[]; mantidos: number }

/** Número da revisão mais nova do catálogo para a variante do pedido, se for maior que a do pedido. */
export function revisaoMaisNova(pedido: Pedido, catalogo: Catalogo): number | null {
  const maior = acharRevisao(catalogo, pedido.variante).revisao
  return maior > pedido.revisao ? maior : null
}

/**
 * Leva o pedido para a revisão mais nova. Itens com o mesmo id mantêm o que já foi feito
 * (marcação, observação, texto editado); itens novos entram em branco; itens que a nova
 * revisão não tem mais saem, e voltam em `saem` para a tela avisar o que se perde.
 */
export function atualizarRevisao(pedido: Pedido, catalogo: Catalogo): Atualizacao {
  const nova = acharRevisao(catalogo, pedido.variante)
  if (nova.revisao <= pedido.revisao) throw new Error('Este pedido já está na revisão mais nova do catálogo.')
  const antigos = new Map(pedido.itens.map(i => [i.itemId, i]))
  const idsNovos = new Set(nova.itens.map(i => i.id))
  const antiga = acharRevisao(catalogo, pedido.variante, pedido.revisao)
  const tagDe = new Map(antiga.itens.map(i => [i.id, i.tag]))
  const itens = nova.itens.map(item => antigos.get(item.id) ?? itemNovo(item))
  const saem = pedido.itens.filter(i => !idsNovos.has(i.itemId)).map(i => ({
    tag: tagDe.get(i.itemId) ?? i.itemId,
    feito: i.feito,
    editada: i.etiquetaEditada.linhas !== null || i.etiquetaEditada.removida,
    observacao: i.observacao !== ''
  }))
  const mantidos = itens.filter(i => antigos.has(i.itemId)).length
  return { pedido: { ...pedido, revisao: nova.revisao, itens }, entram: itens.length - mantidos, saem, mantidos }
}
