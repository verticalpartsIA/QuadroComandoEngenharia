// Ajuste lateral de cada rolo na Zebra ZT230: onde começa a 1ª coluna e a distância entre colunas.
// Fica guardado no navegador do computador ligado à impressora.

export type Ajuste = { deslocamentoMm: number; passoMm: number }
export type RoloComAjuste = 'fios' | 'cabos'

// 15 × 25: medido na foto de uma impressão real (texto 7 mm para o começo na 1ª coluna e andando 1 mm por coluna).
// 30 × 50: ainda sem medida na impressora; segue a geometria teórica.
export const AJUSTE_PADRAO: Record<RoloComAjuste, Ajuste> = {
  fios: { deslocamentoMm: 6, passoMm: 25 },
  cabos: { deslocamentoMm: 0, passoMm: 51 }
}

export const LIMITES_AJUSTE = { deslocamento: [-10, 15], folgaPasso: 3 } as const

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const numero = (v: unknown, padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao)

/** Traz um ajuste lido ou digitado para dentro dos limites; o que não for número volta ao padrão. */
export function limparAjuste(rolo: RoloComAjuste, bruto: Partial<Ajuste> | null | undefined): Ajuste {
  const padrao = AJUSTE_PADRAO[rolo]
  const [min, max] = LIMITES_AJUSTE.deslocamento
  return {
    deslocamentoMm: entre(numero(bruto?.deslocamentoMm, padrao.deslocamentoMm), min, max),
    passoMm: entre(numero(bruto?.passoMm, padrao.passoMm), padrao.passoMm - LIMITES_AJUSTE.folgaPasso, padrao.passoMm + LIMITES_AJUSTE.folgaPasso)
  }
}

const CHAVE = 'vp-zebra-ajuste'

export function lerAjustes(): Record<RoloComAjuste, Ajuste> {
  let salvo: Partial<Record<RoloComAjuste, Partial<Ajuste>>> = {}
  try { salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {} } catch { /* sem armazenamento ou texto estragado: usa o padrão */ }
  return { fios: limparAjuste('fios', salvo.fios), cabos: limparAjuste('cabos', salvo.cabos) }
}

export function gravarAjustes(ajustes: Record<RoloComAjuste, Ajuste>): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(ajustes)) } catch { /* vale só nesta tela */ }
}
