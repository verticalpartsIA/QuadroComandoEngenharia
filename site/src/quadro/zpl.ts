// Geração de ZPL para a Zebra ZT230 (300 dpi, 12 pontos por mm) e plano B em HTML.
// Constantes de medida ficam aqui para ajuste depois do teste na impressora real.
import type { Etiqueta } from './tipos.ts'

export const PONTOS_POR_MM = 12
export const LARGURA = 25 * PONTOS_POR_MM // 300
export const ALTURA = 15 * PONTOS_POR_MM // 180
export const VAO = 1 * PONTOS_POR_MM // 12
export const COLUNAS = 4
export const LARGURA_LINHA = COLUNAS * LARGURA + (COLUNAS - 1) * VAO // 1236 com o vão de 12 pontos
export const FONTE_MINIMA = 2 * PONTOS_POR_MM // 24 pontos = 2 mm
const MARGEM = 6
const FAIXA_BORNE = 5 * PONTOS_POR_MM // 60
const LARGURA_FONTE = 0.8 // largura do caractere / altura (como nas etiquetas atuais da fábrica)

/** Orientação do texto do componente: 'N' lê na horizontal, 'R' gira 90°. Trocar aqui se o teste na Zebra pedir. */
export const ORIENTACAO_COMPONENTE: 'N' | 'R' = 'N'

const limpar = (texto: string) => texto.replace(/[\^~\\\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim()
const larguraTexto = (texto: string, altura: number) => texto.length * Math.round(altura * LARGURA_FONTE)

/** Maior altura (até `maxima`) em que o texto cabe em `disponivel` pontos; devolve a mínima e `cabe: false` se nem assim couber. */
function ajustar(texto: string, maxima: number, disponivel: number): { altura: number; cabe: boolean } {
  for (let altura = maxima; altura >= FONTE_MINIMA; altura--) {
    if (larguraTexto(texto, altura) <= disponivel) return { altura, cabe: true }
  }
  return { altura: FONTE_MINIMA, cabe: false }
}

const fonte = (orientacao: 'N' | 'R', altura: number) => `^A0${orientacao},${altura},${Math.round(altura * LARGURA_FONTE)}`

function componente(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const tag = limpar(e.linhas[0] ?? '')
  const descricao = limpar(e.linhas.slice(1).join(' '))
  const util = LARGURA - 2 * MARGEM
  const a = ajustar(tag, descricao ? 60 : 84, util)
  let zpl = ''
  let excede = !a.cabe
  if (!descricao) {
    zpl += `^FO${x},${Math.round((ALTURA - a.altura) / 2)}${fonte('N', a.altura)}^FB${LARGURA},1,0,C,0^FD${tag}^FS`
    return { zpl, excede }
  }
  const b = ajustar(descricao, 28, util)
  excede = excede || !b.cabe
  const total = a.altura + 12 + b.altura
  const y0 = Math.max(0, Math.round((ALTURA - total) / 2))
  zpl += `^FO${x},${y0}${fonte('N', a.altura)}^FB${LARGURA},1,0,C,0^FD${tag}^FS`
  zpl += `^FO${x},${y0 + a.altura + 12}${fonte('N', b.altura)}^FB${LARGURA},1,0,C,0^FD${descricao}^FS`
  return { zpl, excede }
}

function componenteGirado(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const tag = limpar(e.linhas[0] ?? '')
  const descricao = limpar(e.linhas.slice(1).join(' '))
  const util = ALTURA - 2 * MARGEM
  const a = ajustar(tag, 60, util)
  const b = ajustar(descricao, 28, util)
  const excede = !a.cabe || (descricao !== '' && !b.cabe)
  let zpl = `^FO${x + 70},${MARGEM}${fonte('R', a.altura)}^FB${util},1,0,C,0^FD${tag}^FS`
  if (descricao) zpl += `^FO${x + 70 + a.altura + 12},${MARGEM}${fonte('R', b.altura)}^FB${util},1,0,C,0^FD${descricao}^FS`
  return { zpl, excede }
}

/** Borne e componente de uma bandeira; o texto editado (linhas) vale mais que a ponta original. */
function textosFio(e: Etiqueta): { borne: string; nome: string } {
  if (e.editada) return { borne: e.linhas[0] ?? '', nome: e.linhas[1] ?? '' }
  return { borne: e.pontaA?.borne ?? e.linhas[0] ?? '', nome: e.pontaA?.componente ?? e.linhas[1] ?? '' }
}

function bandeira(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const borne = limpar(textosFio(e).borne)
  const nome = limpar(textosFio(e).nome)
  const util = ALTURA - 2 * MARGEM
  const b = ajustar(borne, 44, util)
  const c = ajustar(nome, 48, LARGURA - 2 * FAIXA_BORNE - 2 * MARGEM)
  const recuo = Math.round((FAIXA_BORNE - b.altura) / 2)
  let zpl = `^FO${x + recuo},${MARGEM}${fonte('R', b.altura)}^FB${util},1,0,C,0^FD${borne}^FS`
  zpl += `^FO${x + LARGURA - FAIXA_BORNE + recuo},${MARGEM}${fonte('R', b.altura)}^FB${util},1,0,C,0^FD${borne}^FS`
  zpl += `^FO${x + FAIXA_BORNE},0^GB2,${ALTURA},2^FS^FO${x + LARGURA - FAIXA_BORNE},0^GB2,${ALTURA},2^FS`
  zpl += `^FO${x + FAIXA_BORNE + MARGEM},${Math.round((ALTURA - c.altura) / 2)}${fonte('N', c.altura)}^FB${LARGURA - 2 * FAIXA_BORNE - 2 * MARGEM},1,0,C,0^FD${nome}^FS`
  return { zpl, excede: !b.cabe || !c.cabe }
}

/** Conteúdo de uma etiqueta de 25 × 15 mm deslocada `x` pontos. A do quadro usa `etiquetaQuadroZpl`. */
export function etiquetaZpl(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  if (e.familia === 'quadro') throw new Error('A etiqueta do quadro não cabe em 25 × 15 mm: use etiquetaQuadroZpl.')
  if (e.familia === 'fio') return bandeira(e, x)
  return ORIENTACAO_COMPONENTE === 'R' ? componenteGirado(e, x) : componente(e, x)
}

export function linhaZpl(quatro: (Etiqueta | null)[]): string {
  let corpo = ''
  quatro.slice(0, COLUNAS).forEach((e, coluna) => {
    if (e) corpo += etiquetaZpl(e, coluna * (LARGURA + VAO)).zpl
  })
  return `^XA^MTT^CI28^PW${LARGURA_LINHA}^LL${ALTURA}^LH0,0${corpo}^PQ1,0,1,Y^XZ`
}

const dasLinhas = (todas: Etiqueta[]) => todas.filter(e => e.familia !== 'quadro')

function agrupar(todas: Etiqueta[]): Etiqueta[][] {
  const lista = dasLinhas(todas)
  const grupos: Etiqueta[][] = []
  for (let i = 0; i < lista.length; i += COLUNAS) grupos.push(lista.slice(i, i + COLUNAS))
  return grupos
}

export function linhasZpl(todas: Etiqueta[]): string {
  return agrupar(todas).map(grupo => linhaZpl([...grupo, ...Array(COLUNAS - grupo.length).fill(null)])).join('\n')
}

export const MINIMO_QUADRO_MM = 40

export function etiquetaQuadroZpl(d: { numero: string; destino: string; tensao: number; potenciaKw: number }, tam: { larguraMm: number; alturaMm: number }): string {
  const larguraMm = Math.max(MINIMO_QUADRO_MM, tam.larguraMm)
  const alturaMm = Math.max(MINIMO_QUADRO_MM, tam.alturaMm)
  const w = Math.round(larguraMm * PONTOS_POR_MM)
  const h = Math.round(alturaMm * PONTOS_POR_MM)
  const ky = alturaMm / 100 // posições verticais acompanham a altura
  const kf = Math.min(larguraMm, alturaMm) / 100 // fontes acompanham o menor lado
  const f = (pontos: number) => Math.max(FONTE_MINIMA, Math.round(pontos * kf))
  const margem = Math.round(60 * (larguraMm / 100))
  const util = w - 2 * margem
  const numero = limpar(d.numero)
  const destino = limpar(d.destino)
  const potencia = String(d.potenciaKw).replace('.', ',')
  const n = ajustarGrande(numero, f(200), util)
  const dest = ajustarGrande(destino, f(64), util)
  const campo = (y: number, altura: number, texto: string) => `^FO${margem},${Math.min(y, h - altura)}${fonte('N', altura)}^FB${util},1,0,L,0^FD${texto}^FS`
  return `^XA^MTT^CI28^PW${w}^LL${h}^LH0,0`
    + campo(Math.round(60 * ky), f(70), 'VERTICALPARTS')
    + campo(Math.round(300 * ky), f(36), 'PEDIDO')
    + campo(Math.round(350 * ky), n, numero)
    + campo(Math.round(650 * ky), f(36), 'DESTINO')
    + campo(Math.round(700 * ky), dest, destino)
    + campo(Math.round(950 * ky), f(72), `${d.tensao} V · ${potencia} kW`)
    + '^PQ1,0,1,Y^XZ'
}

function ajustarGrande(texto: string, maxima: number, disponivel: number): number {
  for (let altura = maxima; altura > FONTE_MINIMA; altura--) if (larguraTexto(texto, altura) <= disponivel) return altura
  return FONTE_MINIMA
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Classe de tamanho de fonte (décimos de milímetro, de 2 em 2). O estilo vive num arquivo do próprio site porque o CSP não aceita estilo embutido. */
const classeFonte = (pontos: number) => `fs${Math.max(20, Math.min(70, Math.floor((pontos / PONTOS_POR_MM) * 10 / 2) * 2))}`

function celula(e: Etiqueta): string {
  if (e.familia === 'fio') {
    const { borne, nome } = textosFio(e)
    const b = ajustar(limpar(borne), 44, ALTURA - 2 * MARGEM)
    const c = ajustar(limpar(nome), 48, LARGURA - 2 * FAIXA_BORNE - 2 * MARGEM)
    return `<div class="et f"><span class="borne ${classeFonte(b.altura)}">${esc(borne)}</span><span class="meio ${classeFonte(c.altura)}">${esc(nome)}</span><span class="borne d ${classeFonte(b.altura)}">${esc(borne)}</span></div>`
  }
  const [tag = '', ...resto] = e.linhas
  const descricao = resto.join(' ')
  const util = LARGURA - 2 * MARGEM
  const a = ajustar(limpar(tag), descricao ? 60 : 84, util)
  const d = ajustar(limpar(descricao), 28, util)
  return `<div class="et c"><b class="${classeFonte(a.altura)}">${esc(tag)}</b>${descricao ? `<small class="${classeFonte(d.altura)}">${esc(descricao)}</small>` : ''}</div>`
}

const tamanhosFonte = Array.from({ length: 26 }, (_, i) => 20 + i * 2)
export const CSS_ETIQUETAS = `@page { size: 103mm 15mm }
body { margin: 0; font-family: Arial, sans-serif; }
.pagina { width: 103mm; height: 15mm; display: flex; gap: 1mm; page-break-after: always; overflow: hidden; }
.et { width: 25mm; height: 15mm; box-sizing: border-box; display: grid; place-items: center; text-align: center; overflow: hidden; font-weight: 700; }
.c b, .c small { display: block; line-height: 1.05; white-space: nowrap; }
.f { grid-template-columns: 5mm minmax(0, 1fr) 5mm; }
.borne { writing-mode: vertical-rl; transform: rotate(180deg); }
.borne.d { transform: none; }
.meio { white-space: nowrap; border-left: .2mm solid #000; border-right: .2mm solid #000; padding: 0 .5mm; height: 100%; display: grid; place-items: center; }
${tamanhosFonte.map(n => `.fs${n} { font-size: ${n / 10}mm; }`).join('\n')}
`

/** Plano B: página do navegador, uma por linha de 4 etiquetas de 25 × 15 mm (103 mm de largura). */
export function paginasHtml(todas: Etiqueta[]): string {
  const paginas = agrupar(todas).map(grupo => `<section class="pagina">${grupo.map(celula).join('')}</section>`).join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><link rel="stylesheet" href="/etiquetas-impressao.css"></head><body>
${paginas}
</body></html>`
}
