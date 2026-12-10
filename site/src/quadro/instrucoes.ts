// Dados da folha "Como colar as etiquetas": o que vai em cada ponta dos cabos com identificação por ponta.
// Sai das próprias etiquetas do pedido, para a folha nunca divergir do que é impresso.
import type { Etiqueta } from './tipos.ts'

export type PontaVia = { sinal: string; de: string; para: string }
export type Via = { quadro: PontaVia; maquina: PontaVia }
export type CaboDaMaquina = { id: string; titulo: string; explicacao: string; quadro: string[] | null; maquina: string[] | null; vias: Via[] }

// pertence: diz, pela ponta do quadro, se a via é daquele cabo (o PE do motor e o do limitador têm o mesmo nome).
const CABOS: { id: string; titulo: string; explicacao: string; pertence: (qc: PontaVia) => boolean }[] = [
  { id: 'motor', titulo: 'Motor', explicacao: 'Força do motor de tração.', pertence: p => p.de.startsWith('QC ') },
  { id: 'freio1', titulo: 'Freio 1', explicacao: 'Bobina do freio 1: cabo PP 2 × 0,75 mm².', pertence: p => p.sinal.startsWith('ZQ1') },
  { id: 'freio2', titulo: 'Freio 2', explicacao: 'Bobina do freio 2: cabo PP 2 × 0,75 mm².', pertence: p => p.sinal.startsWith('ZQ2') },
  { id: 'sinais', titulo: 'Micros e térmico', explicacao: 'Micros dos freios e térmico do motor: cabo de 6 vias.', pertence: p => p.de.startsWith('MT ') && !p.sinal.startsWith('ZQ') },
  { id: 'encoder', titulo: 'Encoder', explicacao: 'O cabo vem pronto da máquina: só as etiquetas do cabo, sem etiquetas de via.', pertence: () => false },
  { id: 'limitador-chave', titulo: 'Limitador · chave', explicacao: 'Chave elétrica do limitador de velocidade: cabo de 3 vias.', pertence: p => p.de.startsWith('KCB OS') },
  { id: 'limitador-bobinas', titulo: 'Limitador · bobinas', explicacao: 'Bobinas de atuação (RTD) e rearme (RRD): cabo de 4 vias.', pertence: p => p.de.startsWith('XB ') },
  { id: 'ULS1', titulo: 'Desaceleração de subida', explicacao: 'Micro ULS1, na última parada: cabo PP 2 × 0,75 mm².', pertence: p => p.de.startsWith('KCB BD') },
  { id: 'DLS1', titulo: 'Desaceleração de descida', explicacao: 'Micro DLS1, na primeira parada: cabo PP 2 × 0,75 mm².', pertence: p => p.de.startsWith('KCB BE') }
]

const semPrefixo = (texto: string | undefined, prefixo: string) => (texto ?? '').replace(prefixo, '').trim()
const ponta = (e: Etiqueta): PontaVia => ({ sinal: e.linhas[0] ?? '', de: semPrefixo(e.linhas[1], 'DE:'), para: semPrefixo(e.linhas[2], 'PARA:') })

export function cabosDaMaquina(todas: Etiqueta[]): CaboDaMaquina[] {
  // Cada via tem dois itens, "…-qc" e "…-maquina"; o par é o mesmo fio.
  const pares = new Map<string, Partial<Via>>()
  for (const e of todas.filter(x => x.bloco.startsWith('vias-'))) {
    const achado = e.itemId.match(/^(.*)-(qc|maquina)$/)
    if (!achado) continue
    pares.set(achado[1], { ...pares.get(achado[1]), [achado[2] === 'qc' ? 'quadro' : 'maquina']: ponta(e) })
  }
  const vias = [...pares.values()].filter((v): v is Via => !!v.quadro && !!v.maquina)
  const doCabo = (itemId: string) => todas.find(e => e.itemId === itemId)?.linhas.slice(0, 3) ?? null
  return CABOS.map(({ pertence, ...c }) => ({
    ...c, quadro: doCabo(`cabo-${c.id}-qc`), maquina: doCabo(`cabo-${c.id}-maquina`), vias: vias.filter(v => pertence(v.quadro))
  })).filter(c => c.quadro || c.maquina || c.vias.length)
}
