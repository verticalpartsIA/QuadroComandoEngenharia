export interface Ficha {
  id: number
  equipamento: string
  codigo: string | null
  titulo: string
  resposta: string
  status: 'rascunho' | 'aprovada' | 'arquivada'
}

// Regra de ouro: na dúvida, não é código. Não achar custa digitar de novo; achar errado mostra outra ficha.
// "erro 39", "Erro: 39", "Err-39", "falha nº 39", "erro número 039". A preposição "no" não vale como "nº".
const PALAVRA = String.raw`(?:erro|error|err|er|falha|c[óo]digo)\s*[:#.\-]?\s*(?:(?:n[º°]\.?|n\.|n[úu]mero)\s*:?\s*)?0?(\d{1,2})`
// "E39" ou "E-39", com dois dígitos e sem espaço ("12 e 39" é conjunção). "borne E12" é identificação de peça.
const LETRA_E = String.raw`(?<!(?:borne|terminal|placa|pino|conector|plugue|fio|rel[eé])\s*)e-?(\d{2})`
// Número seguido de andar, contagem, tempo ou dono não é código.
const OUTRA_COISA = String.raw`(?!\s*(?:[º°ª]|(?:andar|andares|pavimentos?|pisos?|paradas?|vez|vezes|x|min|minutos?|s|seg|segundos?|h|hs|horas?|dias?|d[oa]\s+(?:cliente|pedido|produto|pe[çc]a|item|material|obra))(?![\p{L}\p{N}])))`
const CODIGO = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${PALAVRA}|${LETRA_E})(?![\p{L}\p{N}])${OUTRA_COISA}`, 'giu')

/** Códigos citados no texto, na forma única "Err07", sem repetir. */
export function extrairCodigos(texto: string): string[] {
  const achados = [...texto.matchAll(CODIGO)].map((m) => `Err${(m[1] ?? m[2]).padStart(2, '0')}`)
  return [...new Set(achados)]
}

/**
 * Forma de gravar o campo Código. A busca só acha a forma "Err07", então o resto é recusado.
 * null = ficha sem código; undefined = texto que não é um código.
 */
export function normalizarCodigo(digitado: string): string | null | undefined {
  const texto = digitado.trim()
  if (!texto) return null
  if (/^\d{1,2}$/.test(texto)) return `Err${texto.padStart(2, '0')}`
  const inteiro = [...texto.matchAll(CODIGO)].find((m) => m[0] === texto)
  return inteiro ? extrairCodigos(texto)[0] : undefined
}

export type Resultado =
  | { tipo: 'sem_codigo' }
  | { tipo: 'nao_encontrado'; codigos: string[] }
  | { tipo: 'qual_equipamento'; codigos: string[]; fichas: Ficha[] }
  | { tipo: 'mostrar'; fichas: Ficha[]; faltando: string[] }

export function decidirResposta(codigos: string[], fichas: Ficha[]): Resultado {
  if (!codigos.length) return { tipo: 'sem_codigo' }
  // O administrador enxerga rascunhos: só ficha aprovada vale como resposta.
  const aprovadas = fichas.filter((f) => f.status === 'aprovada' && f.codigo && codigos.includes(f.codigo))
  if (!aprovadas.length) return { tipo: 'nao_encontrado', codigos }
  const repetido = codigos.some((c) => aprovadas.filter((f) => f.codigo === c).length > 1)
  if (repetido) return { tipo: 'qual_equipamento', codigos, fichas: aprovadas }
  return { tipo: 'mostrar', fichas: aprovadas, faltando: semFicha(codigos, aprovadas) }
}

const semFicha = (codigos: string[], fichas: Ficha[]) => codigos.filter((c) => !fichas.some((f) => f.codigo === c))

/** Fichas do equipamento escolhido e os códigos citados que ficaram sem resposta para ele. */
export function doEquipamento(codigos: string[], fichas: Ficha[], equipamento: string) {
  const dele = fichas.filter((f) => f.equipamento === equipamento)
  return { fichas: dele, faltando: semFicha(codigos, dele) }
}
