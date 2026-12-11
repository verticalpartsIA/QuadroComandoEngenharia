import type { Etiqueta } from './tipos.ts'
import { vaiNoRoloDeCabos } from './zpl.ts'

// Filtro da tela de Etiquetas: tamanho (qual rolo) e local da obra.
// As duas pontas de um cabo ficam no mesmo local, para preparar o cabo inteiro de uma vez.
export const LOCAIS = [
  ['quadro', 'Quadro'], ['ultima-altura', 'Última altura'], ['caixa-de-corrida', 'Caixa de corrida'],
  ['pavimentos', 'Pavimentos'], ['cabina', 'Cabina'], ['poco', 'Poço']
] as const
export const TAMANHOS_FILTRO = [['fios', '15 × 25'], ['cabos', '30 × 50']] as const

export type Local = (typeof LOCAIS)[number][0]
export type Filtro = { tamanho: 'todos' | 'fios' | 'cabos'; local: 'todos' | Local }

const POR_BLOCO: Record<string, Local> = {
  'cabos-1-ultima-altura': 'ultima-altura', 'vias-maquina': 'ultima-altura',
  'cabos-2-caixa-de-corrida': 'caixa-de-corrida', 'vias-caixa-de-corrida': 'caixa-de-corrida', 'vias-manobra': 'caixa-de-corrida',
  'vias-portas': 'pavimentos', 'vias-displays': 'pavimentos',
  'cabos-4-cabina': 'cabina', 'vias-cabina': 'cabina',
  'cabos-3-poco': 'poco', 'conectores-poco': 'poco',
  // Blocos das revisões 5 e 6: pedidos que ainda não foram atualizados.
  'cabos-pavimento': 'pavimentos', 'cabos-fim-de-curso': 'caixa-de-corrida', 'cabos-cabina': 'cabina', 'cabos-poco': 'poco', 'cabos-caixa-poco': 'poco'
}

// Itens que dividem o bloco com a caixa de corrida mas são de outro local.
const POR_ITEM: [RegExp, Local][] = [
  [/^cabo-(portas|displays)-pavimento/, 'pavimentos'],
  [/^cabo-poco-D[BC]/, 'poco'],
  [/^via-pit-(gts|bfs)/, 'poco']
]

/** Todo o resto (componentes, fios, botoeira e material) é montagem do quadro. */
export const localDe = (e: Pick<Etiqueta, 'itemId' | 'bloco'>): Local =>
  POR_ITEM.find(([padrao]) => padrao.test(e.itemId))?.[1] ?? POR_BLOCO[e.bloco] ?? 'quadro'

export const filtrar = (etiquetas: Etiqueta[], { tamanho, local }: Filtro): Etiqueta[] => etiquetas.filter(e =>
  (tamanho === 'todos' || (tamanho === 'cabos') === vaiNoRoloDeCabos(e)) && (local === 'todos' || localDe(e) === local))
