import type { Catalogo, ItemCatalogo, Revisao, Variante } from './tipos.ts'

const TENSOES = [220, 380, 440]
const FAMILIAS = ['componente', 'fio', 'quadro', 'cabo']

export const SEM_LISTA = 'Esta variante ainda não tem lista de peças. Peça à Engenharia para montá-la a partir da variante mais próxima.'

export function chaveVariante(variante: Variante): string {
  return `${variante.casaMaquinas ? 'mr' : 'mrl'}-${variante.tensao}v-${variante.potenciaKw}kw`
}

const mesmaVariante = (a: Variante, b: Variante) => chaveVariante(a) === chaveVariante(b)

function textoNaoVazio(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0
}

function validarVariante(valor: unknown): Variante {
  const v = valor as Partial<Variante> | null
  if (!v || typeof v.casaMaquinas !== 'boolean' || !TENSOES.includes(v.tensao as number) ||
    typeof v.potenciaKw !== 'number' || !(v.potenciaKw > 0)) {
    throw new Error('Catálogo inválido: variante com casa de máquinas, tensão (220, 380 ou 440 V) ou potência incorreta.')
  }
  return v as Variante
}

function validarItem(item: ItemCatalogo, revisao: string, ids: Set<string>, tags: Set<string>) {
  if (!textoNaoVazio(item.id)) throw new Error(`Catálogo inválido (${revisao}): item sem id.`)
  if (ids.has(item.id)) throw new Error(`Catálogo inválido (${revisao}): id repetido ${item.id}.`)
  ids.add(item.id)
  if (!textoNaoVazio(item.tag)) throw new Error(`Catálogo inválido (${revisao}): item ${item.id} sem tag.`)
  if (tags.has(item.tag)) throw new Error(`Catálogo inválido (${revisao}): tag repetida ${item.tag}.`)
  tags.add(item.tag)
  if (!textoNaoVazio(item.bloco)) throw new Error(`Catálogo inválido (${revisao}): item ${item.id} sem bloco.`)
  if (item.endereco !== undefined && !textoNaoVazio(item.endereco)) throw new Error(`Catálogo inválido (${revisao}): item ${item.id} com endereço vazio.`)
  if (typeof item.quantidade !== 'number' || !(item.quantidade > 0)) {
    throw new Error(`Catálogo inválido (${revisao}): item ${item.id} com quantidade menor ou igual a zero.`)
  }
  if (!FAMILIAS.includes(item.etiqueta?.familia)) {
    throw new Error(`Catálogo inválido (${revisao}): item ${item.id} com família de etiqueta desconhecida.`)
  }
}

export function validarCatalogo(dados: unknown): Catalogo {
  const catalogo = dados as Catalogo | null
  if (!catalogo || !Array.isArray(catalogo.revisoes)) throw new Error('Catálogo inválido: faltam as revisões.')
  const vistas = new Set<string>()
  for (const revisao of catalogo.revisoes) {
    const variante = validarVariante(revisao.variante)
    const nome = `${chaveVariante(variante)} r${revisao.revisao}`
    if (!Number.isInteger(revisao.revisao) || revisao.revisao < 1) throw new Error(`Catálogo inválido (${nome}): número de revisão incorreto.`)
    if (vistas.has(nome)) throw new Error(`Catálogo inválido: revisão repetida ${nome}.`)
    vistas.add(nome)
    if (!Array.isArray(revisao.itens) || !revisao.itens.length) throw new Error(`Catálogo inválido (${nome}): revisão sem itens.`)
    const ids = new Set<string>()
    const tags = new Set<string>()
    for (const item of revisao.itens) validarItem(item, nome, ids, tags)
  }
  return catalogo
}

export function acharRevisao(catalogo: Catalogo, variante: Variante, revisao?: number): Revisao {
  const candidatas = catalogo.revisoes.filter(r => mesmaVariante(r.variante, variante))
  const achada = revisao === undefined
    ? candidatas.reduce<Revisao | undefined>((maior, r) => (!maior || r.revisao > maior.revisao ? r : maior), undefined)
    : candidatas.find(r => r.revisao === revisao)
  if (!achada) {
    if (revisao !== undefined && candidatas.length > 0) throw new Error(`A revisão ${revisao} desta variante não está mais no catálogo. Peça à Engenharia para restaurá-la.`)
    throw new Error(SEM_LISTA)
  }
  return achada
}

export function variantesDisponiveis(catalogo: Catalogo): Variante[] {
  const unicas = new Map<string, Variante>()
  for (const r of catalogo.revisoes) unicas.set(chaveVariante(r.variante), r.variante)
  return [...unicas.values()]
}
