// Calculadora de cabo de manobra. Mesma conta da calculadora do hub (decisão do Gelson de 06/11/2026): não alterar.
export type Entrada = number | string | undefined

export type EntradaCabos = {
  tipo: 'MR' | 'MRL'
  paradas?: Entrada
  pisoAPiso?: Entrada
  profundidadePoco: Entrada
  overhead: Entrada
  margemMrl?: Entrada
  distanciaMr?: Entrada
  cursoM?: Entrada
}

export type ResultadoCabos =
  | { ok: true; tipo: 'MR' | 'MRL'; curso: number; seio: number; cabine: number; extra: number; extraRotulo: string; total: number; comprar: number }
  | { ok: false; erro: string }

const CABINE_LARGURA_M = 1.5
const CABINE_ALTURA_M = 3.0
const SOBRA_TOPO_M = 2.0
const FOLGA_SEIO_FUNDO_M = 0.15

export const PADRAO_CABOS: EntradaCabos = { tipo: 'MRL', paradas: 9, pisoAPiso: 3.0, profundidadePoco: 1.5, overhead: 4.5, margemMrl: 2.0, distanciaMr: 4.0 }

const num = (v: Entrada): number => {
  const n = Number.parseFloat(String(v))
  return Number.isFinite(n) ? n : 0
}

export function calcularCaboManobra(entrada: EntradaCabos): ResultadoCabos {
  const tipo = entrada.tipo === 'MR' ? 'MR' : 'MRL'
  const paradas = Number.parseInt(String(entrada.paradas), 10) || 0
  const poco = num(entrada.profundidadePoco)
  const temCurso = entrada.cursoM != null && entrada.cursoM !== ''
  if (!temCurso && paradas < 2) return { ok: false, erro: 'A quantidade de paradas deve ser no mínimo 2.' }
  if (poco <= FOLGA_SEIO_FUNDO_M) return { ok: false, erro: 'A profundidade do poço deve ser maior que a folga do chão (15 cm).' }

  const curso = temCurso ? num(entrada.cursoM) : (paradas - 1) * num(entrada.pisoAPiso)
  const alturaSeio = poco - FOLGA_SEIO_FUNDO_M
  const seio = 2 * alturaSeio + (Math.PI * alturaSeio) / 2
  const cabine = CABINE_LARGURA_M + CABINE_ALTURA_M + SOBRA_TOPO_M
  const extra = tipo === 'MRL' ? num(entrada.margemMrl) : num(entrada.distanciaMr)
  const extraRotulo = tipo === 'MRL' ? 'Margem exterior (MRL)' : 'Distância quadro → furo da laje'
  const total = curso + num(entrada.overhead) + seio + cabine + extra
  return { ok: true, tipo, curso, seio, cabine, extra, extraRotulo, total, comprar: Math.ceil(total) }
}
