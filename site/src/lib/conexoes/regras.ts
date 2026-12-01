// Contas e filtros da tela de conexões. Funções puras.
import type { Linha, Obra } from './dados.ts'

/** Comprimentos de um corte, em cm. "84→95" é o original e o revisado; "73" vale para os dois; o resto conta 0. */
export function metrosDe(corte: string): { original: number; revisado: number } {
  const partes = /^\s*(\d+)\s*(?:→\s*(\d+)\s*)?$/.exec(corte)
  if (!partes) return { original: 0, revisado: 0 }
  return { original: Number(partes[1]), revisado: Number(partes[2] ?? partes[1]) }
}

/**
 * Números dos cartões; para os de um bloco, passe só as linhas dele. Linha retirada não entra em nenhum.
 * percentual vai de 0 a 100, sem arredondar; os metros são em metros; blocos é quantos têm alguma linha.
 */
export function indicadores(linhas: Linha[]) {
  const vivas = linhas.filter((l) => !l.retirada)
  const concluidos = vivas.filter((l) => l.montado).length
  // soma em cm inteiros e só divide no fim, para não acumular erro de fração
  let original = 0
  let revisado = 0
  for (const l of vivas) {
    const cm = metrosDe(l.corte)
    original += cm.original
    revisado += cm.revisado
  }
  return {
    total: vivas.length,
    concluidos,
    pendentes: vivas.length - concluidos,
    percentual: vivas.length ? (concluidos * 100) / vivas.length : 0,
    metrosRevisados: revisado / 100,
    metrosOriginais: original / 100,
    blocos: new Set(vivas.map((l) => l.bloco)).size,
  }
}

/** Linhas visíveis, inclusive as retiradas. A busca olha os mesmos campos da página de referência. */
export function filtrar(linhas: Linha[], bloco: number | 'todos', busca: string): Linha[] {
  const procurado = busca.toLowerCase()
  return linhas.filter(
    (l) =>
      (bloco === 'todos' || l.bloco === bloco) &&
      `${l.tag} ${l.rede} ${l.orig} ${l.borne_orig} ${l.dest} ${l.borne_dest} ${l.obs_manual}`
        .toLowerCase()
        .includes(procurado),
  )
}

/** Conteúdo do arquivo "Exportar JSON": a obra aberta com todas as linhas dela. */
export function exportacao(obra: Obra, linhas: Linha[]) {
  return { versao: '1.0', data: new Date().toISOString(), obra, linhas }
}
