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

/** Conteúdo do arquivo "Exportar JSON": a obra aberta com todas as linhas dela. O id de quem criou fica de fora. */
export function exportacao(obra: Obra, linhas: Linha[]) {
  const { criada_por: _, ...semId } = obra
  return { versao: '1.0', data: new Date().toISOString(), obra: semId, linhas }
}

/** Nome do arquivo exportado: o nome da obra, sem o que o sistema de arquivos não aceita, e o dia (local). */
export function nomeDoArquivo(obra: string, dia: Date): string {
  const limpo = obra
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const dois = (n: number) => String(n).padStart(2, '0')
  return `conexoes-${limpo || 'obra'}-${dia.getFullYear()}-${dois(dia.getMonth() + 1)}-${dois(dia.getDate())}.json`
}

/** Nomes dos campos de uma linha no histórico e no "Antes:", na ordem da tabela. */
export const CAMPOS: Record<string, string> = {
  montado: 'Montado', obs: 'Observação', bloco: 'Bloco', tag: '#', rede: 'Rede', orig: 'Origem',
  borne_orig: 'Borne (origem)', term_orig: 'Term. (origem)', dest: 'Destino', borne_dest: 'Borne (destino)',
  term_dest: 'Term. (destino)', cor: 'Cor', mm2: 'mm²', corte: 'Corte', alterada: 'Alterada', retirada: 'Retirada',
}

const emPalavras = (valor: unknown) =>
  typeof valor === 'boolean' ? (valor ? 'sim' : 'não') : valor === null || valor === '' ? '(vazio)' : String(valor)

/** Uma entrada do histórico campo a campo, em palavras. Campo sem valor anterior (linha incluída) vira "—". */
export function mudancasDe(antes: Record<string, unknown>, depois: Record<string, unknown>) {
  const ordem = Object.keys(CAMPOS)
  const posicao = (campo: string) => (ordem.indexOf(campo) + 1 || ordem.length + 1)
  return Object.keys(depois)
    .sort((a, b) => posicao(a) - posicao(b))
    .map((chave) => ({
      campo: CAMPOS[chave] ?? chave,
      antes: chave in antes ? emPalavras(antes[chave]) : '—',
      depois: emPalavras(depois[chave]),
    }))
}
