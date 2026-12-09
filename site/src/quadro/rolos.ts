// Rolos de etiqueta da Zebra ZT230 (300 dpi, 12 pontos por mm) e o ajuste que a impressora recebe para cada um.
import { ALTURA, ALTURA_COMP, LARGURA_LINHA, LARGURA_LINHA_COMP, PONTOS_POR_MM } from './zpl.ts'

export type Rolo = {
  id: string
  nome: string
  uso: string
  larguraMm: number
  alturaMm: number
}

/** Largura de impressão e comprimento da etiqueta, em pontos, como vão no ZPL (^PW e ^LL). */
export type MedidaRolo = { largura: number; comprimento: number }

export const ROLOS: Rolo[] = [
  { id: 'quadro-150', nome: '150 × 150 mm', uso: 'Etiqueta do quadro (grande)', larguraMm: 150, alturaMm: 150 },
  { id: 'quadro-100', nome: '100 × 100 mm', uso: 'Etiqueta do quadro (padrão)', larguraMm: 100, alturaMm: 100 },
  { id: 'componentes-20x30', nome: '20 × 30 mm (altura × largura), 2 por linha', uso: 'Componentes e blocos WEG', larguraMm: LARGURA_LINHA_COMP / PONTOS_POR_MM, alturaMm: ALTURA_COMP / PONTOS_POR_MM },
  { id: 'fios-25x15', nome: '15 × 25 mm (altura × largura), 4 por linha', uso: 'Bandeiras de fio', larguraMm: LARGURA_LINHA / PONTOS_POR_MM, alturaMm: ALTURA / PONTOS_POR_MM }
]

export const ROLO_PADRAO = 'quadro-100'

export const acharRolo = (id: string): Rolo => ROLOS.find(r => r.id === id) ?? ROLOS.find(r => r.id === ROLO_PADRAO)!

export function medidaDoRolo(rolo: Rolo): MedidaRolo {
  return { largura: Math.round(rolo.larguraMm * PONTOS_POR_MM), comprimento: Math.round(rolo.alturaMm * PONTOS_POR_MM) }
}

/**
 * Ajuste da ZT230 para o rolo: sensor de espaço entre etiquetas (^MNY), transferência térmica com ribbon (^MTT),
 * largura e comprimento (^PW, ^LL) e gravação na impressora (^JUS). Depois vem a calibração do sensor (~JC).
 */
export function zplConfigurarRolo(rolo: Rolo): string {
  const { largura, comprimento } = medidaDoRolo(rolo)
  return `^XA^MNY^MTT^PW${largura}^LL${comprimento}^LH0,0^JUS^XZ\n~JC`
}
