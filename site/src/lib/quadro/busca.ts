import type { Borne, Componente } from './tipos.ts'

// O teclado do celular e os documentos usam menos tipográfico e travessão no lugar do hífen.
const normalizar = (texto: string) => texto.replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase()

/**
 * "AA 2" é componente (código ou apelido) e marcação exata. Um termo só é marcação, componente ou os dois:
 * devolve tudo o que casar, para o técnico escolher.
 */
export function acharBornes(texto: string, componentes: Componente[], bornes: Borne[]): Borne[] {
  const [primeiro, ...resto] = normalizar(texto).split(' ')
  const marcacao = resto.join(' ')
  const doTermo = new Set(
    componentes.filter((c) => [c.codigo, ...c.apelidos].some((n) => normalizar(n) === primeiro)).map((c) => c.id),
  )
  if (!primeiro) return []
  // a marcação (posição) ou o rótulo gravado na peça
  const casa = (b: Borne, termo: string) =>
    normalizar(b.marcacao) === termo || (!!b.rotulo && normalizar(b.rotulo) === termo)
  return bornes.filter((b) =>
    marcacao ? doTermo.has(b.componente_id) && casa(b, marcacao) : doTermo.has(b.componente_id) || casa(b, primeiro),
  )
}
