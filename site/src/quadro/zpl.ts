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
// Componentes: etiqueta de 30 mm de altura por 50 mm de largura, 2 por linha. Fios: 15 mm de altura por 25 de largura, 4 por linha (103 mm).
export const LARGURA_COMP = 50 * PONTOS_POR_MM // 600
export const ALTURA_COMP = 30 * PONTOS_POR_MM // 360
export const COLUNAS_COMP = 2
export const VAO_COMP = 1 * PONTOS_POR_MM // 12
export const LARGURA_LINHA_COMP = COLUNAS_COMP * LARGURA_COMP + (COLUNAS_COMP - 1) * VAO_COMP // 1212 (101 mm)
const ENTRELINHA = 1.15
/** Blocos de contato WEG da botoeira de inspeção: etiqueta de 15 × 25 mm só com o texto no meio (sem faixas de borne). */
export const ehBlocoWeg = (e: Etiqueta) => e.familia === 'componente' && e.bloco === 'comp-d-botoeira-inspecao'
/** Altura da letra do tipo (NF/NA) nos blocos WEG: 2,0 mm. A tag do contato chega a 6 mm. */
const ALTURA_TIPO_WEG = 2 * PONTOS_POR_MM
/** Etiqueta que vai no rolo de 30 × 50 mm: cabo PP ou componente que não é bloco WEG. */
export const vaiNoRoloDeComponentes = (e: Etiqueta) => e.familia === 'cabo' || (e.familia === 'componente' && !ehBlocoWeg(e))
const VAO_ENTRE_TEXTOS = 12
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

export type LinhasComponente = { tag: string[]; alturaTag: number; descricao: string[]; alturaDescricao: number; excede: boolean }

/** Maior fonte em que a tag (até 4 linhas) e a descrição cabem nos 30 × 50 mm (altura × largura); nunca abaixo de 2 mm. */
export function dividirComponente(tagBruta: string, descricaoBruta: string): LinhasComponente {
  const tag = limpar(tagBruta)
  const descricao = limpar(descricaoBruta)
  const util = LARGURA_COMP - 2 * MARGEM
  const alto = ALTURA_COMP - 2 * MARGEM
  const tamanhosDescricao = descricao ? [28, 26, 24] : [0]
  const tentar = (htMinimo: number, maxLinhas: number): LinhasComponente | null => {
    for (let ht = 84; ht >= htMinimo; ht--) {
      const lt = quebrar(tag, ht, util)
      if (!lt || lt.length > maxLinhas) continue
      for (const hd of tamanhosDescricao) {
        const ld = descricao ? quebrar(descricao, hd, util) : []
        if (!ld) continue
        const total = lt.length * ht * ENTRELINHA + (descricao ? VAO_ENTRE_TEXTOS + ld.length * hd * ENTRELINHA : 0)
        if (total <= alto) return { tag: lt, alturaTag: ht, descricao: ld, alturaDescricao: descricao ? hd : 0, excede: false }
      }
    }
    return null
  }
  // Prefere a tag em poucas linhas, desde que a letra fique com pelo menos 3 mm; senão quebra mais e usa a maior letra que couber.
  for (let linhas = 1; linhas <= 4; linhas++) {
    const achado = tentar(3 * PONTOS_POR_MM, linhas)
    if (achado) return achado
  }
  const achado = tentar(FONTE_MINIMA, 4)
  if (achado) return achado
  return { tag: quebrar(tag, FONTE_MINIMA, util) ?? [tag], alturaTag: FONTE_MINIMA, descricao: descricao ? quebrar(descricao, FONTE_MINIMA, util) ?? [descricao] : [], alturaDescricao: descricao ? FONTE_MINIMA : 0, excede: true }
}

function componente(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const d = dividirComponente(e.linhas[0] ?? '', e.linhas.slice(1).join(' '))
  const passo = (h: number) => Math.round(h * ENTRELINHA)
  const total = d.tag.length * passo(d.alturaTag) + (d.descricao.length ? VAO_ENTRE_TEXTOS + d.descricao.length * passo(d.alturaDescricao) : 0)
  let y = Math.max(0, Math.round((ALTURA_COMP - total) / 2))
  let zpl = ''
  for (const linha of d.tag) {
    zpl += `^FO${x},${y}${fonte('N', d.alturaTag)}^FB${LARGURA_COMP},1,0,C,0^FD${linha}^FS`
    y += passo(d.alturaTag)
  }
  if (d.descricao.length) y += VAO_ENTRE_TEXTOS
  for (const linha of d.descricao) {
    zpl += `^FO${x},${y}${fonte('N', d.alturaDescricao)}^FB${LARGURA_COMP},1,0,C,0^FD${linha}^FS`
    y += passo(d.alturaDescricao)
  }
  return { zpl, excede: d.excede }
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

/** Bloco WEG em 15 × 25 mm: só o texto (tag grande e, se houver, o tipo menor), centrado na horizontal e na vertical. */
function textoCentral(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const [tag = '', ...resto] = e.linhas.map(limpar).filter(Boolean)
  const extra = resto.join(' ')
  const util = LARGURA - 2 * MARGEM
  const alto = ALTURA - 2 * MARGEM
  const t = ajustar(tag, 72, util)
  const d = extra ? ajustar(extra, ALTURA_TIPO_WEG, util) : { altura: 0, cabe: true }
  const total = () => Math.round(t.altura * ENTRELINHA) + (extra ? 6 + Math.round(d.altura * ENTRELINHA) : 0)
  while (total() > alto && t.altura > FONTE_MINIMA) t.altura--
  let y = Math.max(0, Math.round((ALTURA - total()) / 2))
  let zpl = `^FO${x + MARGEM},${y}${fonte('N', t.altura)}^FB${util},1,0,C,0^FD${tag}^FS`
  if (extra) {
    y += Math.round(t.altura * ENTRELINHA) + 6
    zpl += `^FO${x + MARGEM},${y}${fonte('N', d.altura)}^FB${util},1,0,C,0^FD${extra}^FS`
  }
  return { zpl, excede: !t.cabe || !d.cabe || total() > alto }
}

/** Linhas de um cabo PP em 30 × 50 mm: a primeira (o que é o cabo) maior, as demais iguais, cada uma na sua linha. */
function alturasCabo(e: Etiqueta): { linhas: { texto: string; altura: number }[]; excede: boolean } {
  let excede = false
  const linhas = e.linhas.map(limpar).filter(Boolean).map((texto, i) => {
    const a = ajustar(texto, i === 0 ? 60 : 40, LARGURA_COMP - 2 * MARGEM)
    if (!a.cabe) excede = true
    return { texto, altura: a.altura }
  })
  const total = linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)
  return { linhas, excede: excede || total > ALTURA_COMP - 2 * MARGEM }
}

function cabo(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  const { linhas, excede } = alturasCabo(e)
  let y = Math.max(0, Math.round((ALTURA_COMP - linhas.reduce((soma, l) => soma + Math.round(l.altura * ENTRELINHA), 0)) / 2))
  let zpl = ''
  for (const l of linhas) {
    zpl += `^FO${x},${y}${fonte('N', l.altura)}^FB${LARGURA_COMP},1,0,C,0^FD${l.texto}^FS`
    y += Math.round(l.altura * ENTRELINHA)
  }
  return { zpl, excede }
}

/** Conteúdo de uma etiqueta deslocada `x` pontos: componente em 30 × 50 mm (altura × largura), fio em 15 × 25 mm. A do quadro usa `etiquetaQuadroZpl`. */
export function etiquetaZpl(e: Etiqueta, x: number): { zpl: string; excede: boolean } {
  if (e.familia === 'quadro') throw new Error('A etiqueta do quadro tem tamanho próprio: use etiquetaQuadroZpl.')
  if (e.familia === 'fio') return bandeira(e, x)
  if (e.familia === 'cabo') return cabo(e, x)
  if (ehBlocoWeg(e)) return textoCentral(e, x)
  return componente(e, x)
}

/** Uma linha do rolo: 2 componentes de 30 × 50 mm ou 4 fios de 15 × 25 mm (decide pela primeira etiqueta). */
export function linhaZpl(grupo: (Etiqueta | null)[]): string {
  const primeira = grupo.find(e => e)
  const comp = primeira ? vaiNoRoloDeComponentes(primeira) : false
  const colunas = comp ? COLUNAS_COMP : COLUNAS
  const passo = comp ? LARGURA_COMP + VAO_COMP : LARGURA + VAO
  let corpo = ''
  grupo.slice(0, colunas).forEach((e, coluna) => {
    if (e) corpo += etiquetaZpl(e, coluna * passo).zpl
  })
  return `^XA^MTT^CI28^PW${comp ? LARGURA_LINHA_COMP : LARGURA_LINHA}^LL${comp ? ALTURA_COMP : ALTURA}^LH0,0${corpo}^PQ1,0,1,Y^XZ`
}

const dasLinhas = (todas: Etiqueta[]) => todas.filter(e => e.familia !== 'quadro')
const ehComponente = vaiNoRoloDeComponentes

function emGrupos(lista: Etiqueta[], colunas: number): Etiqueta[][] {
  const grupos: Etiqueta[][] = []
  for (let i = 0; i < lista.length; i += colunas) grupos.push(lista.slice(i, i + colunas))
  return grupos
}

/** Componentes e fios usam rolos diferentes: cada família tem o seu trabalho de impressão. */
function agrupar(todas: Etiqueta[]): { comp: Etiqueta[][]; fios: Etiqueta[][] } {
  const lista = dasLinhas(todas)
  return { comp: emGrupos(lista.filter(ehComponente), COLUNAS_COMP), fios: emGrupos(lista.filter(e => !ehComponente(e)), COLUNAS) }
}

const zplDosGrupos = (grupos: Etiqueta[][], colunas: number) =>
  grupos.map(grupo => linhaZpl([...grupo, ...Array(colunas - grupo.length).fill(null)])).join('\n')

/** ZPL dos componentes, 2 por linha em rolo de 30 × 50 mm (altura × largura). */
export const componentesZpl = (todas: Etiqueta[]) => zplDosGrupos(agrupar(todas).comp, COLUNAS_COMP)
/** ZPL dos fios, 4 por linha em rolo de 15 × 25 mm (altura × largura). */
export const fiosZpl = (todas: Etiqueta[]) => zplDosGrupos(agrupar(todas).fios, COLUNAS)
export const linhasZpl = (todas: Etiqueta[]) => [componentesZpl(todas), fiosZpl(todas)].filter(Boolean).join('\n')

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
  if (ehBlocoWeg(e)) {
    const [tag = '', ...resto] = e.linhas.map(limpar).filter(Boolean)
    const extra = resto.join(' ')
    const t = ajustar(tag, 72, LARGURA - 2 * MARGEM)
    const d = extra ? ajustar(extra, ALTURA_TIPO_WEG, LARGURA - 2 * MARGEM) : null
    return `<div class="et t"><b class="${classeFonte(t.altura)}">${esc(tag)}</b>${d ? `<small class="${classeFonte(d.altura)}">${esc(extra)}</small>` : ''}</div>`
  }
  const d = dividirComponente(e.linhas[0] ?? '', e.linhas.slice(1).join(' '))
  const tag = d.tag.map(l => `<b class="${classeFonte(d.alturaTag)}">${esc(l)}</b>`).join('')
  const descricao = d.descricao.map(l => `<small class="${classeFonte(d.alturaDescricao)}">${esc(l)}</small>`).join('')
  return `<div class="et c">${tag}${descricao}</div>`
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

/** Plano B: página do navegador. Componentes em linhas de 2 etiquetas de 30 × 50 mm (101 mm de largura); fios em linhas de 4 de 15 × 25 mm (103 mm). */
export function paginasHtml(todas: Etiqueta[]): string {
  const { comp, fios } = agrupar(todas)
  const pagina = (classe: string) => (grupo: Etiqueta[]) => `<section class="${classe}">${grupo.map(celula).join('')}</section>`
  const paginas = [...comp.map(pagina('pagina comp')), ...fios.map(pagina('pagina'))].join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><link rel="stylesheet" href="/etiquetas-impressao.css"></head><body>
${paginas}
</body></html>`
}
