import { acharRevisao } from './catalogo.ts'
import { pendencias } from './pedido.ts'
import { TEXTO_AUTOTUNING } from './textos.ts'
import type { Catalogo, Pedido } from './tipos.ts'

export type LinhaFolha = { feito: boolean; tag: string; descricao: string; endereco: string; codigoPeca: string; observacao: string }
export type DadosFolha = { bloqueada: boolean; motivos: string[]; linhas: LinhaFolha[]; autotuning: string; procedimentos: string }

export function dadosFolha(pedido: Pedido, catalogo: Catalogo): DadosFolha {
  const revisao = acharRevisao(catalogo, pedido.variante, pedido.revisao)
  const motivos = pendencias(pedido, catalogo)
  const linhas = revisao.itens.filter(item => !item.soEtiqueta).map(item => {
    const doPedido = pedido.itens.find(i => i.itemId === item.id)
    const codigo = item.codigoPeca ?? (item.etiqueta.familia === 'componente' ? 'PENDENTE' : '—')
    return { feito: doPedido?.feito ?? false, tag: item.tag, descricao: item.descricao, endereco: item.endereco ?? '—', codigoPeca: codigo, observacao: doPedido?.observacao ?? '' }
  })
  const texto = TEXTO_AUTOTUNING ?? 'PENDENTE'
  return { bloqueada: motivos.length > 0, motivos, linhas, autotuning: texto, procedimentos: texto }
}
