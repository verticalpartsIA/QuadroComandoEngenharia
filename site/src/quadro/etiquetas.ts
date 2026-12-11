import { acharRevisao } from './catalogo.ts'
import { PADRAO_CABOS, calcularCaboManobra } from './cabos.ts'
import type { Catalogo, EtiquetaCatalogo, Etiqueta, ItemCatalogo, ItemPedido, Metragem, Pedido, PontaFio } from './tipos.ts'

const nomeDoItemNaoAchado = 'Item não encontrado neste pedido.'

function base(item: ItemCatalogo, id: string, editado: ItemPedido['etiquetaEditada'] | undefined, linhas: string[], extra: Partial<Etiqueta> = {}): Etiqueta {
  const novas = editado?.linhas ?? null
  return {
    id, itemId: item.id, familia: item.etiqueta.familia, bloco: item.bloco,
    ...(item.endereco ? { endereco: item.endereco } : {}),
    ...(item.aviso ? { aviso: item.aviso } : {}),
    linhas: novas ?? linhas,
    pendente: item.etiqueta.familia === 'componente' && item.codigoPeca === null,
    excede: false, // calculado na geração do ZPL (zpl.ts), que conhece o tamanho real da etiqueta
    editada: novas !== null,
    ...extra
  }
}

const bandeira = (ponta: PontaFio): string[] => [ponta.borne, ponta.componente, ponta.borne]

// Cabo de andar em andar: o trecho 1 vai do quadro ao último pavimento; os seguintes descem um a um.
// Em cada ponta, {de} é o lado onde a etiqueta é colada. Sem as paradas não há trechos.
function deAndarEmAndar(paradas: number, quadro: string, andar: string, texto: string[], fio: (i: number) => string) {
  return Array.from({ length: paradas }, (_, i) => {
    const cima = i ? `${andar} ${paradas - i + 1}` : quadro
    const baixo = `${andar} ${paradas - i}`
    return ([['A', cima, baixo], ['B', baixo, cima]] as const).map(([ponta, de, para]) => ({
      trecho: i + 1, ponta, linhas: texto.map(l => l.replaceAll('{fio}', fio(i)).replaceAll('{de}', de).replaceAll('{para}', para))
    }))
  }).flat()
}

// O fio dos contatos em série ganha uma letra por trecho (131, 131B, 131C…), pulando o A, que é outro fio.
const letraDoTrecho = (i: number) => (i === 0 ? '' : i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`)

const virgula = (n: number) => String(n).replace('.', ',')

function metrosDo(metros: Metragem, pedido: Pedido): string | null {
  if ('fixo' in metros) return virgula(metros.fixo)
  if ('porParada' in metros) return pedido.paradas ? virgula(pedido.paradas * metros.porParada + metros.mais) : null
  const r = calcularCaboManobra({ ...PADRAO_CABOS, tipo: pedido.variante.casaMaquinas ? 'MR' : 'MRL', paradas: pedido.paradas })
  return pedido.paradas && r.ok ? String(r.comprar) : null
}

/** Última linha do cabo: "3 VIAS · 16 m". Sem as paradas, o comprimento que depende delas não é inventado. */
function medidasDoCabo(modelo: Extract<EtiquetaCatalogo, { familia: 'cabo' }>, pedido: Pedido): string[] {
  const metros = modelo.metros ? metrosDo(modelo.metros, pedido) : null
  const medida = [modelo.vias, metros ? `${metros} m` : null].filter(Boolean).join(' · ')
  return medida ? [medida] : []
}

// A chave do fio da série dos contatos de porta, no andar `andar` de `paradas`: 131 entra no último, 132 volta do primeiro.
function fioDaSerie(papel: 'entrada' | 'saida', andar: number, paradas: number): string {
  if (papel === 'saida' && andar === 1) return '132'
  return `131${letraDoTrecho(paradas - andar + (papel === 'saida' ? 1 : 0))}`
}

export function montarEtiquetas(pedido: Pedido, catalogo: Catalogo): Etiqueta[] {
  const revisao = acharRevisao(catalogo, pedido.variante, pedido.revisao)
  const todas: Etiqueta[] = []
  for (const item of revisao.itens) {
    const editado = pedido.itens.find(i => i.itemId === item.id)?.etiquetaEditada
    if (editado?.removida) continue
    const modelo = item.etiqueta
    if (modelo.familia === 'componente') {
      for (let n = 1; n <= item.quantidade; n++) todas.push(base(item, `${item.id}#${n}`, editado, modelo.linhas))
    } else if (modelo.familia === 'fio' && modelo.porAndar) {
      const texto = editado?.linhas ?? ['{fio}', 'DE: {de}', 'PARA: {para}']
      const { papel, sufixo } = modelo.porAndar
      const paradas = pedido.paradas ?? 0
      for (let andar = paradas; andar >= 1; andar--) {
        const sinal = papel ? fioDaSerie(papel, andar, paradas) : modelo.pontaA.componente
        const contato = `${andar}${sufixo}`
        for (const [ponta, de, para] of [['A', modelo.pontaA.borne, contato], ['B', contato, modelo.pontaA.borne]] as const) {
          const linhas = texto.map(l => l.replaceAll('{fio}', sinal).replaceAll('{de}', de).replaceAll('{para}', para))
          todas.push({ ...base(item, `${item.id}#${andar}${ponta}`, editado, linhas, { dePara: true, trecho: paradas - andar + 1 }), linhas, modelo: texto })
        }
      }
    } else if (modelo.familia === 'fio' && modelo.porTrecho) {
      const texto = editado?.linhas ?? ['{fio}', 'DE: {de}', 'PARA: {para}']
      const sinal = modelo.pontaA.componente
      for (const t of deAndarEmAndar(pedido.paradas ?? 0, modelo.pontaA.borne, 'PAV', texto, i => sinal + (modelo.serie ? letraDoTrecho(i) : '')))
        todas.push({ ...base(item, `${item.id}#${t.trecho}${t.ponta}`, editado, t.linhas, { dePara: true, trecho: t.trecho }), linhas: t.linhas, modelo: texto })
    } else if (modelo.familia === 'cabo' && modelo.porTrecho) {
      const texto = editado?.linhas ?? modelo.linhas
      for (const t of deAndarEmAndar(pedido.paradas ?? 0, modelo.porTrecho, 'PAVIMENTO', texto, () => '')) {
        const linhas = [...t.linhas, `Pedido ${pedido.numero}`]
        todas.push({ ...base(item, `${item.id}#${t.trecho}${t.ponta}`, editado, linhas, { trecho: t.trecho }), linhas, modelo: texto })
      }
    } else if (modelo.familia === 'fio' && modelo.dePara) {
      const { pontaA, pontaB } = modelo
      todas.push(base(item, `${item.id}#A`, editado, [pontaA.componente, `DE: ${pontaA.borne}`, `PARA: ${pontaB.borne}`], { dePara: true }))
    } else if (modelo.familia === 'fio') {
      todas.push(base(item, `${item.id}#A`, editado, bandeira(modelo.pontaA), { pontaA: modelo.pontaA, pontaB: modelo.pontaB }))
      if (!modelo.umaPonta) todas.push(base(item, `${item.id}#B`, editado, bandeira(modelo.pontaB), { pontaA: modelo.pontaB, pontaB: modelo.pontaA }))
    } else if (modelo.familia === 'cabo') {
      // Sem a quantidade de paradas não há como saber quantos cabos de pavimento existem: nada é inventado.
      const pavimentos = modelo.porParada ? Array.from({ length: pedido.paradas ?? 0 }, (_, i) => String(i + 1)) : ['']
      const texto = editado?.linhas ?? modelo.linhas
      for (const n of pavimentos) {
        const linhas = [...texto.map(l => l.replaceAll('{n}', n)), ...medidasDoCabo(modelo, pedido), `Pedido ${pedido.numero}`]
        for (const ponta of modelo.umaPonta ? ['A'] : ['A', 'B']) todas.push({ ...base(item, `${item.id}#${n}${ponta}`, editado, linhas), linhas, modelo: texto })
      }
    } else {
      const { numero, cliente, obra, destino, variante, paradas } = pedido
      todas.push(base(item, `${item.id}#1`, editado, [numero, cliente, obra, destino, `${variante.tensao} V · ${variante.potenciaKw} kW`, ...(paradas ? [`${paradas} paradas`] : [])]))
    }
  }
  // As vias de pavimento saem juntas por trecho, na ordem em que o técnico monta.
  const porTrecho = (e: Etiqueta) => e.familia === 'fio' && e.trecho !== undefined
  const andares = todas.filter(porTrecho)
  const blocos = [...new Set(andares.map(e => e.bloco))]
  andares.sort((a, b) => blocos.indexOf(a.bloco) - blocos.indexOf(b.bloco) || a.trecho! - b.trecho!)
  return [...todas.filter(e => !porTrecho(e)), ...andares]
}

export function selecionar(todas: Etiqueta[], filtro: { blocos?: string[]; ids?: string[] }): Etiqueta[] {
  const { blocos, ids } = filtro
  return todas.filter(e => (!blocos || blocos.includes(e.bloco)) && (!ids || ids.includes(e.id)))
}

export function blocosDe(todas: Etiqueta[]): { bloco: string; total: number }[] {
  const contagem = new Map<string, number>()
  for (const e of todas) contagem.set(e.bloco, (contagem.get(e.bloco) ?? 0) + 1)
  return [...contagem].map(([bloco, total]) => ({ bloco, total }))
}

function alterar(pedido: Pedido, itemId: string, mudanca: (atual: ItemPedido['etiquetaEditada']) => ItemPedido['etiquetaEditada']): Pedido {
  if (!pedido.itens.some(i => i.itemId === itemId)) throw new Error(nomeDoItemNaoAchado)
  return { ...pedido, itens: pedido.itens.map(i => (i.itemId === itemId ? { ...i, etiquetaEditada: mudanca(i.etiquetaEditada) } : i)) }
}

export const editarEtiqueta = (pedido: Pedido, itemId: string, linhas: string[]): Pedido =>
  alterar(pedido, itemId, atual => ({ ...atual, linhas }))

export const removerEtiqueta = (pedido: Pedido, itemId: string): Pedido =>
  alterar(pedido, itemId, atual => ({ ...atual, removida: true }))
