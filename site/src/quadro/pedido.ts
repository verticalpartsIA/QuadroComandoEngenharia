import { acharRevisao, chaveVariante } from './catalogo.ts'
import type { Catalogo, Pedido, Variante } from './tipos.ts'

const agoraPadrao = () => new Date().toISOString()
const normalizar = (texto: string) => texto.trim().toUpperCase()

export type DadosPedido = { numero: string; cliente: string; obra: string; destino: string; variante: Variante }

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
  const revisao = acharRevisao(catalogo, dados.variante)
  return {
    id: `pedido-${crypto.randomUUID()}`,
    numero, cliente, obra, destino,
    variante: dados.variante,
    revisao: revisao.revisao,
    chave: chaveVariante(dados.variante),
    criadoEm: agora(),
    itens: revisao.itens.map(item => ({
      itemId: item.id, feito: false, feitoEm: null, observacao: '', etiquetaEditada: { linhas: null, removida: false }
    })),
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
  return { feitos: pedido.itens.filter(item => item.feito).length, total: pedido.itens.length }
}

export function pendencias(pedido: Pedido, catalogo: Catalogo): string[] {
  const revisao = acharRevisao(catalogo, pedido.variante, pedido.revisao)
  return revisao.itens
    .filter(item => item.codigoPeca === null && item.etiqueta.familia === 'componente')
    .map(item => `${item.tag}: código de peça pendente`)
}
