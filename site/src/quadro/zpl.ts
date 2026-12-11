// Geração de ZPL para a Zebra ZT230 (300 dpi, 12 pontos por mm) e plano B em HTML.
// Constantes de medida ficam aqui para ajuste depois do teste na impressora real.
import type { Ajuste } from './ajuste.ts'
import type { Etiqueta } from './tipos.ts'

export const PONTOS_POR_MM = 12
export const LARGURA = 25 * PONTOS_POR_MM // 300
export const ALTURA = 15 * PONTOS_POR_MM // 180
export const VAO = 1 * PONTOS_POR_MM // 12
export const COLUNAS = 4
export const LARGURA_LINHA = COLUNAS * LARGURA + (COLUNAS - 1) * VAO // 1236 com o vão de 12 pontos
export const FONTE_MINIMA = 2 * PONTOS_POR_MM // 24 pontos = 2 mm
// Cabos PP: etiqueta de 30 mm de altura por 50 mm de largura, 2 por linha (101 mm). Fios, componentes e pinos: 15 mm de altura por 25 de largura, 4 por linha (103 mm).
export const LARGURA_CABO = 50 * PONTOS_POR_MM // 600
export const ALTURA_CABO = 30 * PONTOS_POR_MM // 360
export const COLUNAS_CABO = 2
export const VAO_CABO = 1 * PONTOS_POR_MM // 12
export const LARGURA_LINHA_CABO = COLUNAS_CABO * LARGURA_CABO + (COLUNAS_CABO - 1) * VAO_CABO // 1212 (101 mm)
const ENTRELINHA = 1.15
/** Altura da letra do segundo texto (NF/NA) nas etiquetas de componente: 2,0 mm. A tag chega a 6 mm. */
const ALTURA_TIPO = 2 * PONTOS_POR_MM
/** Abaixo de 3 mm numa linha só, a tag de componente passa a quebrar em até 3 linhas. */
const ALTURA_PARA_QUEBRAR = 3 * PONTOS_POR_MM
/** Só os cabos PP vão no rolo de 30 × 50 mm; fios, componentes e pinos vão no de 15 × 25 mm. */
export const vaiNoRoloDeCabos = (e: Etiqueta) => e.familia === 'cabo'
const MARGEM = 6
const FAIXA_BORNE = 5 * PONTOS_POR_MM // 60
const LARGURA_FONTE = 0.8 // largura do caractere / altura (como nas etiquetas atuais da fábrica)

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

/** Quebra o texto em linhas de no máximo `disponivel` pontos, cortando só depois de hífen, barra ou espaço; null se uma palavra sozinha não couber. */
function quebrar(texto: string, altura: number, disponivel: number): string[] | null {
  const porLinha = Math.floor(disponivel / Math.max(1, Math.round(altura * LARGURA_FONTE)))
  if (porLinha < 1) return null
  const linhas: string[] = []
  let atual = ''
  for (const pedaco of texto.split(/(?<=[-/ ])/)) {
    if (pedaco.trimEnd().length > porLinha) return null
    if ((atual + pedaco).trimEnd().length <= porLinha) atual += pedaco
    else { linhas.push(atual.trimEnd()); atual = pedaco }
  }
  if (atual.trim()) linhas.push(atual.trimEnd())
  return linhas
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

/** Texto de um componente em 15 × 25 mm: tag grande (quebrada se for longa) e, se houver, o tipo menor. */
function layoutComponente(e: Etiqueta): { tag: string[]; alturaTag: number; extra: string[]; alturaExtra: number; excede: boolean } {
  const [tag = '', ...resto] = e.linhas.map(limpar).filter(Boolean)
  const extra = resto.join(' ')
  const util = LARGURA - 2 * MARGEM
  const alto = ALTURA - 2 * MARGEM
  // O segundo texto (NF/NA ou o que o operador escrever) sai em 2 mm, em até 3 linhas.
  const quebrado = extra ? quebrar(extra, ALTURA_TIPO, util) : []
  const extraCabe = quebrado !== null && quebrado.length <= 3
  const linhasExtra = extraCabe ? quebrado : [extra]
  const resta = alto - (extra ? 6 + linhasExtra.length * Math.round(ALTURA_TIPO * ENTRELINHA) : 0)
  const montar = (linhas: string[], altura: number, cabe = true) => ({ tag: linhas, alturaTag: altura, extra: linhasExtra, alturaExtra: ALTURA_TIPO, excede: !cabe || !extraCabe })
  const unica = ajustar(tag, 72, util)
  const alturaUnica = Math.min(unica.altura, Math.floor(resta / ENTRELINHA))
  if (unica.cabe && alturaUnica >= ALTURA_PARA_QUEBRAR) return montar([tag], alturaUnica)
  for (let altura = 60; altura >= FONTE_MINIMA; altura--) {
    const linhas = quebrar(tag, altura, util)
    if (linhas && linhas.length <= 3 && linhas.length * Math.round(altura * ENTRELINHA) <= resta) return montar(linhas, altura)
  }
  return montar([tag], FONTE_MINIMA, false)
}

/** Componente em 15 × 25 mm: só o texto, centrado na horizontal e na vertical. */
function textoCentral(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const l = layoutComponente(e)
  const util = LARGURA - 2 * MARGEM
  const passo = Math.round(l.alturaTag * ENTRELINHA)
  const passoExtra = Math.round(l.alturaExtra * ENTRELINHA)
  const total = l.tag.length * passo + (l.extra.length ? 6 + l.extra.length * passoExtra : 0)
  let y = Math.max(0, Math.round((ALTURA - total) / 2))
  let zpl = ''
  for (const linha of l.tag) {
    zpl += `^FO${x + MARGEM},${y}${fonte('N', l.alturaTag)}^FB${util},1,0,C,0^FD${linha}^FS`
    y += passo
  }
  l.extra.forEach((linha, i) => { zpl += `^FO${x + MARGEM},${y + 6 + i * passoExtra}${fonte('N', l.alturaExtra)}^FB${util},1,0,C,0^FD${linha}^FS` })
  return { zpl, excede: l.excede }
}

/** Linhas de um cabo PP em 30 × 50 mm: a primeira (o que é o cabo) um pouco maior, as demais iguais, cada uma na sua linha. */
function alturasCabo(e: Etiqueta): { linhas: { texto: string; altura: number }[]; excede: boolean } {
  let excede = false
  const linhas = e.linhas.map(limpar).filter(Boolean).map((texto, i) => {
    const a = ajustar(texto, i === 0 ? 44 : 40, LARGURA_CABO - 2 * MARGEM)
    if (!a.cabe) excede = true
    return { texto, altura: a.altura }
  })
  const total = linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)
  return { linhas, excede: excede || total > ALTURA_CABO - 2 * MARGEM }
}

function cabo(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const { linhas, excede } = alturasCabo(e)
  let y = Math.max(0, Math.round((ALTURA_CABO - linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)) / 2))
  let zpl = ''
  for (const l of linhas) {
    zpl += `^FO${x},${y}${fonte('N', l.altura)}^FB${LARGURA_CABO},1,0,C,0^FD${l.texto}^FS`
    y += Math.round(l.altura * ENTRELINHA)
  }
  return { zpl, excede }
}

/** Via com de/para em 15 × 25 mm: o sinal maior e as duas linhas centradas. */
function linhasDePara(e: Etiqueta): { linhas: { texto: string; altura: number }[]; excede: boolean } {
  let excede = false
  const linhas = e.linhas.map(limpar).filter(Boolean).map((texto, i) => {
    const a = ajustar(texto, i === 0 ? 56 : 36, LARGURA - 2 * MARGEM)
    if (!a.cabe) excede = true
    return { texto, altura: a.altura }
  })
  const total = linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)
  return { linhas, excede: excede || total > ALTURA - 2 * MARGEM }
}

function dePara(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const { linhas, excede } = linhasDePara(e)
  let y = Math.max(0, Math.round((ALTURA - linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)) / 2))
  let zpl = ''
  for (const l of linhas) {
    zpl += `^FO${x + MARGEM},${y}${fonte('N', l.altura)}^FB${LARGURA - 2 * MARGEM},1,0,C,0^FD${l.texto}^FS`
    y += Math.round(l.altura * ENTRELINHA)
  }
  return { zpl, excede }
}

/** Conteúdo de uma etiqueta deslocada `x` pontos: cabo em 30 × 50 mm (altura × largura), fio e componente em 15 × 25 mm. A do quadro usa `etiquetaQuadroZpl`. */
export function etiquetaZpl(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  if (e.familia === 'quadro') throw new Error('A etiqueta do quadro tem tamanho próprio: use etiquetaQuadroZpl.')
  if (e.dePara) return dePara(e, x)
  if (e.familia === 'fio') return bandeira(e, x)
  if (e.familia === 'cabo') return cabo(e, x)
  return textoCentral(e, x)
}

/** Largura da cabeça de impressão da ZT230 (104 mm). Nada sai além dela. */
const LARGURA_CABECA = 104 * PONTOS_POR_MM

/** Onde cada coluna começa. Sem ajuste, vale a medida teórica do rolo. */
function geometria(cabo: boolean, ajuste?: Ajuste): { passo: number; inicio: number; largura: number } {
  const teorica = cabo ? LARGURA_LINHA_CABO : LARGURA_LINHA
  const passo = ajuste ? Math.round(ajuste.passoMm * PONTOS_POR_MM) : cabo ? LARGURA_CABO + VAO_CABO : LARGURA + VAO
  const inicio = ajuste ? Math.round(ajuste.deslocamentoMm * PONTOS_POR_MM) : 0
  const fim = inicio + ((cabo ? COLUNAS_CABO : COLUNAS) - 1) * passo + (cabo ? LARGURA_CABO : LARGURA)
  return { passo, inicio, largura: ajuste ? Math.min(LARGURA_CABECA, Math.max(teorica, fim)) : teorica }
}

/** Uma linha de teste: o contorno e o número de cada etiqueta, para conferir o ajuste no rolo. */
export function testeZpl(cabo: boolean, ajuste: Ajuste): string {
  const { passo, inicio, largura } = geometria(cabo, ajuste)
  const [w, h, colunas] = cabo ? [LARGURA_CABO, ALTURA_CABO, COLUNAS_CABO] : [LARGURA, ALTURA, COLUNAS]
  let corpo = ''
  for (let i = 0; i < colunas; i++) {
    const x = inicio + i * passo
    corpo += `^FO${Math.max(0, x)},0^GB${w},${h},3^FS^FO${Math.max(0, x)},${Math.round(h / 2) - 30}${fonte('N', 60)}^FB${w},1,0,C,0^FD${i + 1}^FS`
  }
  return `^XA^MTT^CI28^PW${largura}^LL${h}^LH0,0${corpo}^PQ1,0,1,Y^XZ`
}

/** Uma linha do rolo: 2 cabos de 30 × 50 mm ou 4 etiquetas de 15 × 25 mm (decide pela primeira etiqueta). */
export function linhaZpl(grupo: (Etiqueta | null)[], ajuste?: Ajuste): string {
  const primeira = grupo.find(e => e)
  const comp = primeira ? vaiNoRoloDeCabos(primeira) : false
  const colunas = comp ? COLUNAS_CABO : COLUNAS
  const { passo, inicio, largura } = geometria(comp, ajuste)
  let corpo = ''
  grupo.slice(0, colunas).forEach((e, coluna) => {
    if (e) corpo += etiquetaZpl(e, inicio + coluna * passo).zpl
  })
  return `^XA^MTT^CI28^PW${largura}^LL${comp ? ALTURA_CABO : ALTURA}^LH0,0${corpo}^PQ1,0,1,Y^XZ`
}

const dasLinhas = (todas: Etiqueta[]) => todas.filter(e => e.familia !== 'quadro')

function emGrupos(lista: Etiqueta[], colunas: number): Etiqueta[][] {
  const grupos: Etiqueta[][] = []
  for (let i = 0; i < lista.length; i += colunas) grupos.push(lista.slice(i, i + colunas))
  return grupos
}

/** Cabos e etiquetas pequenas usam rolos diferentes: cada rolo tem o seu trabalho de impressão. */
function agrupar(todas: Etiqueta[]): { cabos: Etiqueta[][]; fios: Etiqueta[][] } {
  const lista = dasLinhas(todas)
  return { cabos: emGrupos(lista.filter(vaiNoRoloDeCabos), COLUNAS_CABO), fios: emGrupos(lista.filter(e => !vaiNoRoloDeCabos(e)), COLUNAS) }
}

const zplDosGrupos = (grupos: Etiqueta[][], colunas: number, ajuste?: Ajuste) =>
  grupos.map(grupo => linhaZpl([...grupo, ...Array(colunas - grupo.length).fill(null)], ajuste)).join('\n')

/** ZPL dos cabos PP, 2 por linha em rolo de 30 × 50 mm (altura × largura). */
export const cabosZpl = (todas: Etiqueta[], ajuste?: Ajuste) => zplDosGrupos(agrupar(todas).cabos, COLUNAS_CABO, ajuste)
/** ZPL de fios, componentes e pinos, 4 por linha em rolo de 15 × 25 mm (altura × largura). */
export const fiosZpl = (todas: Etiqueta[], ajuste?: Ajuste) => zplDosGrupos(agrupar(todas).fios, COLUNAS, ajuste)
export const linhasZpl = (todas: Etiqueta[]) => [cabosZpl(todas), fiosZpl(todas)].filter(Boolean).join('\n')

export const MINIMO_QUADRO_MM = 40

export type DadosQuadro = { numero: string; cliente: string; obra: string; destino: string; tensao: number; potenciaKw: number; paradas?: number }

export function etiquetaQuadroZpl(d: DadosQuadro, tam: { larguraMm: number; alturaMm: number }): string {
  const larguraMm = Math.max(MINIMO_QUADRO_MM, tam.larguraMm)
  const alturaMm = Math.max(MINIMO_QUADRO_MM, tam.alturaMm)
  const w = Math.round(larguraMm * PONTOS_POR_MM)
  const h = Math.round(alturaMm * PONTOS_POR_MM)
  const ky = alturaMm / 100 // posições verticais acompanham a altura
  const kf = Math.min(larguraMm, alturaMm) / 100 // fontes acompanham o menor lado
  const f = (pontos: number) => Math.max(FONTE_MINIMA, Math.round(pontos * kf))
  const margem = Math.round(60 * (larguraMm / 100))
  const util = w - 2 * margem
  const potencia = String(d.potenciaKw).replace('.', ',')
  const campo = (y: number, maxima: number, texto: string) => {
    const altura = ajustarGrande(texto, f(maxima), util)
    return `^FO${margem},${Math.min(Math.round(y * ky), h - altura)}${fonte('N', altura)}^FB${util},1,0,L,0^FD${texto}^FS`
  }
  return `^XA^MTT^CI28^PW${w}^LL${h}^LH0,0`
    + campo(60, 70, 'VERTICALPARTS')
    + campo(190, 130, `PEDIDO ${limpar(d.numero)}`)
    + campo(400, 56, `CLIENTE: ${limpar(d.cliente)}`)
    + campo(500, 56, `OBRA: ${limpar(d.obra)}`)
    + campo(600, 56, `DESTINO: ${limpar(d.destino)}`)
    + campo(680, 36, 'QUADRO DE COMANDO')
    + campo(760, 80, `${d.tensao} V · ${potencia} kW`)
    + campo(880, 80, d.paradas ? `${d.paradas} PARADAS` : 'PARADAS: ____')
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
  if (e.dePara) {
    const linhas = linhasDePara(e).linhas.map((l, i) => { const m = i === 0 ? 'b' : 'small'; return `<${m} class="${classeFonte(l.altura)}">${esc(l.texto)}</${m}>` })
    return `<div class="et t">${linhas.join('')}</div>`
  }
  if (e.familia === 'fio') {
    const { borne, nome } = textosFio(e)
    const b = ajustar(limpar(borne), 44, ALTURA - 2 * MARGEM)
    const c = ajustar(limpar(nome), 48, LARGURA - 2 * FAIXA_BORNE - 2 * MARGEM)
    return `<div class="et f"><span class="borne ${classeFonte(b.altura)}">${esc(borne)}</span><span class="meio ${classeFonte(c.altura)}">${esc(nome)}</span><span class="borne d ${classeFonte(b.altura)}">${esc(borne)}</span></div>`
  }
  if (e.familia === 'cabo') {
    const linhas = alturasCabo(e).linhas.map((l, i) => { const m = i === 0 ? 'b' : 'small'; return `<${m} class="${classeFonte(l.altura)}">${esc(l.texto)}</${m}>` })
    return `<div class="et c">${linhas.join('')}</div>`
  }
  const l = layoutComponente(e)
  const tag = l.tag.map(t => `<b class="${classeFonte(l.alturaTag)}">${esc(t)}</b>`).join('')
  return `<div class="et t">${tag}${l.extra.map(t => `<small class="${classeFonte(l.alturaExtra)}">${esc(t)}</small>`).join('')}</div>`
}

const tamanhosFonte = Array.from({ length: 26 }, (_, i) => 20 + i * 2)
export const CSS_ETIQUETAS = `@page { size: 103mm 15mm }
body { margin: 0; font-family: Arial, sans-serif; }
.pagina { width: 103mm; height: 15mm; display: flex; gap: 1mm; page-break-after: always; overflow: hidden; }
.et { width: 25mm; height: 15mm; box-sizing: border-box; display: grid; place-items: center; text-align: center; overflow: hidden; font-weight: 700; }
@page comp { size: 101mm 30mm }
.pagina.comp { width: 101mm; height: 30mm; gap: 1mm; page: comp; }
.et.c { width: 50mm; height: 30mm; display: flex; flex-direction: column; justify-content: center; align-items: center; }
.c b, .c small { display: block; line-height: 1.15; white-space: nowrap; }
.c small { margin-top: .5mm; }
.et.t { display: flex; flex-direction: column; justify-content: center; align-items: center; }
.t b, .t small { display: block; line-height: 1.15; white-space: nowrap; }
.f { grid-template-columns: 5mm minmax(0, 1fr) 5mm; }
.borne { writing-mode: vertical-rl; transform: rotate(180deg); }
.borne.d { transform: none; }
.meio { white-space: nowrap; border-left: .2mm solid #000; border-right: .2mm solid #000; padding: 0 .5mm; height: 100%; display: grid; place-items: center; }
${tamanhosFonte.map(n => `.fs${n} { font-size: ${n / 10}mm; }`).join('\n')}
`

/** Plano B: página do navegador. Cabos em linhas de 2 etiquetas de 30 × 50 mm (101 mm de largura); o resto em linhas de 4 de 15 × 25 mm (103 mm). */
export function paginasHtml(todas: Etiqueta[]): string {
  const { cabos, fios } = agrupar(todas)
  const pagina = (classe: string) => (grupo: Etiqueta[]) => `<section class="${classe}">${grupo.map(celula).join('')}</section>`
  const paginas = [...cabos.map(pagina('pagina comp')), ...fios.map(pagina('pagina'))].join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><link rel="stylesheet" href="/etiquetas-impressao.css"></head><body>
${paginas}
</body></html>`
}
