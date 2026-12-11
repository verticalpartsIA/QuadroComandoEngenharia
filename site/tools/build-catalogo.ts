// Monta o catálogo de uma variante a partir da lista de materiais (CSV, códigos VPMP) e da Parts list do esquema ZL.
// Roda com `npm run catalogo`. O que não se encaixa vira pendência no relatório, nunca é inventado.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chaveVariante, validarCatalogo } from '../src/quadro/catalogo.ts'
import type { ItemCatalogo, Metragem, Revisao, Variante } from '../src/quadro/tipos.ts'
import { lerPartsList, lerPartsListRaw, linhasSemMarca, marcasSemDescricao, type ItemPartsList } from './parts-list.ts'
import type { ItemPartsList } from './parts-list.ts'

export type Material = { codigo: string; descricao: string; quantidade: number; tipo: 'fixo' | 'variavel'; tipoEmBranco?: true }

const sem = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
const numero = (texto: string) => Number.parseFloat(texto.trim().replace(',', '.'))

export function lerListaMateriais(csv: string, variante: string): Material[] {
  const linhas = csv.split(/\r?\n/)
  const inicio = linhas.findIndex(l => l.startsWith('QUADRO DE COMANDO') && l.includes(variante))
  if (inicio < 0) throw new Error(`Variante ${variante} não encontrada na lista de materiais.`)
  const materiais: Material[] = []
  for (const linha of linhas.slice(inicio + 1)) {
    if (linha.startsWith('QUADRO DE COMANDO')) break
    const [tipo = '', , codigo = '', descricao = '', quantidade = ''] = linha.split(';')
    const t = sem(tipo)
    if (!codigo.trim() || !['', 'FIXO', 'VARIAVEL'].includes(t)) continue
    const material: Material = { codigo: codigo.trim(), descricao: descricao.trim(), quantidade: numero(quantidade), tipo: t === 'VARIAVEL' ? 'variavel' : 'fixo' }
    if (t === '') material.tipoEmBranco = true
    materiais.push(material)
  }
  return materiais
}

// Lista de fios (de-para) oficial, revisão 30/10, exportada da tabela conexoes_linhas do banco do quadro.
// Uma linha por fio, campos separados por "|": bloco, ordem, tag, rede, origem, borne, terminal, destino, borne, terminal, cor, seção, corte, observação, P (perigo), A (alerta).
export type Fio = {
  bloco: number; ordem: number; tag: string; rede: string
  orig: string; borneOrig: string; termOrig: string; dest: string; borneDest: string; termDest: string
  cor: string; mm2: string; corte: string; obs: string; perigo: boolean; alerta: boolean
}

export function lerFios(texto: string): Fio[] {
  return texto.split(/\r?\n/).filter(l => l.trim()).map((linha, i) => {
    const c = linha.split('|')
    if (c.length !== 16) throw new Error(`Lista de fios: linha ${i + 1} com ${c.length} campos em vez de 16.`)
    return {
      bloco: Number(c[0]), ordem: Number(c[1]), tag: c[2], rede: c[3], orig: c[4], borneOrig: c[5], termOrig: c[6],
      dest: c[7], borneDest: c[8], termDest: c[9], cor: c[10], mm2: c[11], corte: c[12], obs: c[13], perigo: c[14] === 'P', alerta: c[15] === 'A'
    }
  })
}

const BLOCOS_FIOS: Record<number, string> = {
  1: 'fios-1-pe', 2: 'fios-2-potencia', 3: 'fios-3-220vca', 4: 'fios-4-110vca-freio', 5: 'fios-5-24vcc', 6: 'fios-6-botoeira', 7: 'fios-7-can-jumpers'
}

// Bornes que a lista cita e a peça montada não tem (fotos da Engenharia, 30/11): a etiqueta sai marcada para conferir.
function avisoFisico(componente: string, borne: string): string | null {
  if (componente === 'SW' && ['73', '74', '11', '12'].includes(borne)) return `O SW montado (CWB40 + BFB-22) não tem o borne ${borne}.`
  if (componente === 'BY' && borne === '11') return 'O BY montado (CWC012.01E) não tem o borne 11.'
  return null
}

// Nome do componente na bandeira (25 mm de largura): o prefixo MCTC- e o nome comprido não cabem na etiqueta.
const NOME_NA_BANDEIRA: Record<string, string> = {
  'MCTC-KCB-B4A': 'KCB-B4A', 'MCTC-ERB-A1': 'ERB-A1', 'MCTC-PCB-D1': 'PCB-D1', 'MCTC-MCB-C3': 'MCB-C3', 'CHAPA BOTOEIRA': 'BOTOEIRA'
}
const nomeNaBandeira = (componente: string) => NOME_NA_BANDEIRA[componente] ?? componente

function itemDoFio(f: Fio): ItemCatalogo {
  const avisos = [
    avisoFisico(f.orig, f.borneOrig), avisoFisico(f.dest, f.borneDest),
    f.perigo ? f.obs : null, f.alerta ? f.obs : null
  ].filter((a, i, todos): a is string => !!a && todos.indexOf(a) === i)
  return {
    id: `fio-${f.tag.replace('#', '')}`, tag: f.tag,
    descricao: `${f.orig} ${f.borneOrig} → ${f.dest} ${f.borneDest} · ${f.cor} ${f.mm2} mm² · ${f.corte} cm`,
    bloco: BLOCOS_FIOS[f.bloco] ?? `fios-${f.bloco}`, local: 'Quadro', codigoPeca: null, quantidade: 1, tipo: 'fixo', folhaEsquema: null,
    fonte: 'conexoes', conferidoPor: null, conferidoEm: null, ...(avisos.length ? { aviso: avisos.join(' ') } : {}),
    etiqueta: { familia: 'fio', pontaA: { borne: f.borneOrig, componente: nomeNaBandeira(f.orig) }, pontaB: { borne: f.borneDest, componente: nomeNaBandeira(f.dest) } }
  }
}

// Blocos dos componentes, na ordem do painel N2 (mesmas letras do mapa de endereços). O que não tem endereço entra pela tag.
const BLOCOS_COMPONENTES: { bloco: string; letras: string; tags: string[] }[] = [
  { bloco: 'comp-a-inversor', letras: 'A', tags: [] },
  { bloco: 'comp-b-placas', letras: "B", tags: ['MCTC-KCB-B4A', 'MCTC-PCB-D1'] },
  { bloco: 'comp-c-liberacao-freio', letras: 'C', tags: [] },
  { bloco: 'comp-d-botoeira-inspecao', letras: 'D', tags: ['CIS', 'CIU', 'CID', 'MES', 'S1', 'TIS'] },
  { bloco: 'comp-e-h-disjuntores', letras: 'EH', tags: ['QF', 'QFB1', 'QFB2', 'QFB3', 'QFB4', 'DQFB1', 'DQFB2', 'DQFB3'] },
  { bloco: 'comp-f-contatores', letras: 'F', tags: ['BY', 'FX', 'SW'] },
  { bloco: 'comp-g-transformador', letras: 'G', tags: [] },
  { bloco: 'comp-j-tomada-e-luz', letras: 'J', tags: ['CZ', 'CTRL', 'DRT-A', 'LIHS1'] }
]
const blocoDe = (tag: string, endereco?: string) => {
  const letra = endereco?.match(/^N2-([A-Z])/)?.[1]
  const achado = BLOCOS_COMPONENTES.find(b => (letra && b.letras.includes(letra)) || b.tags.some(t => tag === t || tag.startsWith(t + '-')))
  return achado?.bloco ?? 'comp-outros'
}
const slug = (texto: string) => texto.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Botoeira de inspeção dentro do quadro: 17 blocos de contato WEG (4 NF + 13 NA), cada um com uma etiqueta de componente
// e duas bandeiras de terminal (NF: 1 e 2, NA: 3 e 4). Não vem do diagrama; vem de `fontes/botoeira-inspecao-blocos.txt`.
export type BlocoBotoeira = { nome: string; tipo: 'NF' | 'NA'; atuador: string; funcao: string }
export function lerBlocosBotoeira(texto: string): BlocoBotoeira[] {
  const blocos = texto.split(/\r?\n/).filter(l => l.trim()).map((linha, i) => {
    const c = linha.split('|')
    if (c.length !== 4 || (c[1] !== 'NF' && c[1] !== 'NA')) throw new Error(`Bloco da botoeira, linha ${i + 1}: esperado nome|NF ou NA|atuador|função.`)
    return { nome: c[0].trim(), tipo: c[1] as 'NF' | 'NA', atuador: c[2].trim(), funcao: c[3].trim() }
  })
  const nf = blocos.filter(b => b.tipo === 'NF').length
  if (blocos.length !== 17 || nf !== 4) throw new Error(`A botoeira de inspeção precisa de 17 blocos (4 NF e 13 NA); a fonte tem ${blocos.length} (${nf} NF).`)
  return blocos
}
// Destino de cada terminal dos blocos: "BLOCO:terminal|DESTINO:borne" (dois destinos separados por ";" quando o terminal recebe dois fios).
export type DestinoBotoeira = { terminal: string; destinos: { componente: string; borne: string }[] }
export function lerDestinosBotoeira(texto: string, blocos: BlocoBotoeira[]): DestinoBotoeira[] {
  const validos = new Set(blocos.flatMap(b => (b.tipo === 'NF' ? ['1', '2'] : ['3', '4']).map(t => `${b.nome}:${t}`)))
  const lidos = texto.split(/\r?\n/).filter(l => l.trim()).map((linha, i) => {
    const [terminal, resto] = linha.split('|')
    if (!terminal || !resto) throw new Error(`Destino da botoeira, linha ${i + 1}: esperado terminal|destino.`)
    const destinos = resto.split(';').map(d => { const [componente, borne] = d.trim().split(':'); return { componente, borne } })
    if (!validos.has(terminal.trim()) || destinos.some(d => !d.componente || !d.borne)) throw new Error(`Destino da botoeira, linha ${i + 1}: terminal ou destino inválido (${linha}).`)
    return { terminal: terminal.trim(), destinos }
  })
  if (new Set(lidos.map(l => l.terminal)).size !== validos.size || lidos.length !== validos.size) throw new Error(`Faltam ou sobram destinos: a botoeira tem ${validos.size} terminais e a fonte ${lidos.length} linhas.`)
  return lidos
}
// Peças que não se compram à parte: vêm montadas na placa. Levam o código da placa e a descrição própria.
const VEM_COM_A_PLACA: Record<string, string> = {
  'MCTC-KCB-B4A-F1': 'MCTC-KCB-B4A', 'MCTC-KCB-B4A-F2': 'MCTC-KCB-B4A', 'MCTC-KCB-B4A-F3': 'MCTC-KCB-B4A', 'MCTC-KCB-B4A-OVP': 'MCTC-KCB-B4A'
}
const ATUADORES_SUBSTITUIDOS = new Set(['CIS', 'CIU', 'CID', 'MES', 'S1', 'TIS'])
const CODIGO_BLOCO = { NF: 'VPMP-862', NA: 'VPMP-861' } as const

export type CaboPP = { id: string; bloco: string; descricao: string; linhas: string[]; porParada?: boolean; umaPonta?: boolean; porTrecho?: string; vias?: string; metros?: Metragem; aviso?: string }
// id: só quando o mesmo borne do quadro tem dois fios (os dois 202 do limitador).
export type ViaMaquina = { sinal: string; quadro: string; maquina: string; id?: string; bloco?: 'vias-caixa-de-corrida' | 'vias-manobra' | 'vias-cabina' | 'vias-portas' | 'vias-displays'; soOutraPonta?: boolean; soNoQuadro?: boolean; aviso?: string }
// Derivação de cada pavimento: prumada = nome da prumada ("PPP"); sufixo = nome do contato em cada andar ("DS" → 2DS); papel = fio da série dos contatos de porta.
export type ViaPavimento = { id: string; bloco: string; sinal: string; prumada: string; sufixo: string; papel?: 'entrada' | 'saida' }
export type PinoPoco = { conector: string; pino: string; sinal: string }

// O desenho de chicote VPB-221 usa o DA com 4 vias; a caixa do poço tem 6 (inclui 122A e 123).
const AVISO_PINO: Record<string, string> = {
  'DA:3': 'A caixa do poço usa DA de 6 vias; o chicote VPB-221 foi desenhado com 4, sem o 122A. Confira antes de ligar.',
  'DA:5': 'A caixa do poço usa DA de 6 vias; o chicote VPB-221 foi desenhado com 4, sem o 123. Confira antes de ligar.',
  'PT3:11': 'Opcional.', 'PT3:12': 'Opcional.'
}

/** Uma linha por pino ligado: conector|pino|sinal. Cavidade vazia não entra. */
export function lerConectoresPoco(texto: string): PinoPoco[] {
  return texto.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const [conector, pino, sinal] = l.split('|').map(c => c.trim())
    if (!conector || !pino || !sinal) throw new Error(`Linha de conector do poço incompleta: ${l}`)
    return { conector, pino, sinal }
  })
}

// Os quatro endereços da obra onde os cabos são instalados.
const LOCAL_DO_CABO: Record<string, string> = {
  'cabos-1-ultima-altura': 'Última altura', 'cabos-2-caixa-de-corrida': 'Caixa de corrida', 'cabos-3-poco': 'Poço', 'cabos-4-cabina': 'Cabina'
}

function itemDoCabo(c: CaboPP): ItemCatalogo {
  return {
    id: `cabo-${c.id}`, tag: `CABO ${c.id}`, descricao: c.descricao, bloco: c.bloco, local: LOCAL_DO_CABO[c.bloco] ?? 'Caixa de corrida', soEtiqueta: true, codigoPeca: null, quantidade: 1,
    tipo: c.porParada || c.porTrecho ? 'variavel' : 'fixo', folhaEsquema: null, fonte: 'conexoes', conferidoPor: null, conferidoEm: null, ...(c.aviso ? { aviso: c.aviso } : {}),
    etiqueta: { familia: 'cabo', linhas: c.linhas, ...(c.porParada ? { porParada: true } : {}), ...(c.umaPonta ? { umaPonta: true } : {}), ...(c.porTrecho ? { porTrecho: c.porTrecho } : {}), ...(c.vias ? { vias: c.vias } : {}), ...(c.metros ? { metros: c.metros } : {}) }
  }
}

/** Cada via do cabo da máquina tem uma etiqueta em cada ponta, com o de/para visto daquele lado. */
function itensDaVia(v: ViaMaquina): ItemCatalogo[] {
  return ([['qc', 'no quadro', v.quadro, v.maquina], ['maquina', 'na máquina', v.maquina, v.quadro]] as const).filter(([lado]) => (!v.soOutraPonta || lado === 'maquina') && (!v.soNoQuadro || lado === 'qc')).map(([lado, onde, de, para]) => ({
    id: `via-${v.id ?? slug(v.quadro)}-${lado}`, tag: `Via ${v.sinal} ${de} > ${para}`, descricao: `Via ${v.sinal}${v.bloco ? '' : `, ponta ${onde}`}: de ${de} para ${para}`,
    bloco: v.bloco ?? 'vias-maquina', local: v.bloco === 'vias-cabina' ? 'Cabina' : v.bloco ? 'Caixa de corrida' : 'Última altura', soEtiqueta: true, codigoPeca: null, quantidade: 1, tipo: 'fixo', folhaEsquema: null, fonte: 'conexoes', conferidoPor: null, conferidoEm: null,
    ...(v.aviso ? { aviso: v.aviso } : {}), etiqueta: { familia: 'fio', pontaA: { borne: de, componente: v.sinal }, pontaB: { borne: para, componente: v.sinal }, umaPonta: true, dePara: true }
  }))
}

/** Fio da derivação de cada pavimento: uma etiqueta por andar em cada ponta, a partir das paradas do pedido. */
function itemDaViaPavimento(v: ViaPavimento): ItemCatalogo {
  return {
    id: `via-${v.id}`, tag: `Via ${v.sinal} ${v.prumada} > ${v.sufixo}`, descricao: `Via ${v.sinal} da derivação de cada pavimento (${v.sufixo}), ligada à prumada ${v.prumada}`,
    bloco: v.bloco, local: 'Caixa de corrida', soEtiqueta: true, codigoPeca: null, quantidade: 1, tipo: 'variavel', folhaEsquema: null, fonte: 'conexoes', conferidoPor: null, conferidoEm: null,
    etiqueta: { familia: 'fio', pontaA: { borne: v.prumada, componente: v.sinal }, pontaB: { borne: v.sufixo, componente: v.sinal }, dePara: true, porAndar: { sufixo: v.sufixo, ...(v.papel ? { papel: v.papel } : {}) } }
  }
}

function itemDoPino(p: PinoPoco): ItemCatalogo {
  const borne = `${p.conector}:${p.pino}`
  const ponta = { borne, componente: p.sinal }
  const aviso = AVISO_PINO[borne]
  return {
    id: `poco-${slug(p.conector)}-${p.pino}`, tag: `Poço ${borne}`, descricao: `Caixa de inspeção do poço, conector ${p.conector} pino ${p.pino}: ${p.sinal}`,
    bloco: 'conectores-poco', local: 'Poço', soEtiqueta: true, codigoPeca: null, quantidade: 1, tipo: 'fixo', folhaEsquema: null, fonte: 'conexoes', conferidoPor: null, conferidoEm: null,
    ...(aviso ? { aviso } : {}), etiqueta: { familia: 'fio', pontaA: ponta, pontaB: ponta, umaPonta: true }
  }
}

type Entrada = { destinosBotoeira?: DestinoBotoeira[]; blocosBotoeira?: BlocoBotoeira[]; variante: Variante; materiais: Material[]; partes: ItemPartsList[]; mapa: Record<string, string>; enderecos?: Record<string, string>; fios?: Fio[]; cabos?: CaboPP[]; conectoresPoco?: PinoPoco[]; viasMaquina?: ViaMaquina[]; viasPavimento?: ViaPavimento[]; revisao: number; agora?: () => string }

export function montarRevisao({ variante, materiais, partes, mapa, enderecos, fios = [], blocosBotoeira = [], destinosBotoeira = [], cabos = [], conectoresPoco = [], viasMaquina = [], viasPavimento = [], revisao, agora = () => new Date().toISOString() }: Entrada): { revisao: Revisao; pendencias: string[] } {
  const pendencias: string[] = []
  const porCodigo = new Map<string, Material>()
  for (const m of materiais) {
    if (!(m.quantidade > 0)) {
      pendencias.push(`quantidade zero na lista de materiais, fora do catálogo: ${m.codigo}`)
      continue
    }
    const antes = porCodigo.get(m.codigo)
    porCodigo.set(m.codigo, antes ? { ...antes, quantidade: antes.quantidade + m.quantidade } : m)
    if (m.tipoEmBranco) pendencias.push(`tipo em branco: ${m.codigo}`)
  }
  const reivindicados = new Set<string>()
  const itens: ItemCatalogo[] = [{
    id: 'quadro', tag: 'QDC', descricao: 'Etiqueta do quadro (pedido, cliente, obra, destino, tensão, potência e paradas)', bloco: 'quadro', local: 'Quadro',
    codigoPeca: null, quantidade: 1, tipo: 'fixo', folhaEsquema: null, fonte: 'csv', conferidoPor: null, conferidoEm: null, etiqueta: { familia: 'quadro' }
  }]
  for (const parte of partes.filter(p => p.local === 'Control cabinat' && !(blocosBotoeira.length && ATUADORES_SUBSTITUIDOS.has(p.tag)))) {
    const placa = VEM_COM_A_PLACA[parte.tag]
    const codigo = placa ? mapa[placa] : mapa[parte.tag]
    const material = codigo ? porCodigo.get(codigo) : undefined
    if (!codigo) pendencias.push(`código sem mapa: ${parte.tag}`)
    else if (!material) pendencias.push(`mapa aponta para código fora da lista de materiais: ${parte.tag} → ${codigo}`)
    if (material) reivindicados.add(material.codigo)
    const endereco = enderecos?.[parte.tag] ?? (placa ? enderecos?.[placa] : undefined)
    if (enderecos && !endereco) pendencias.push(`endereço sem mapa: ${parte.tag}`)
    itens.push({
      id: slug(parte.tag), tag: parte.tag, descricao: placa ? parte.significado : material?.descricao ?? parte.significado, bloco: blocoDe(parte.tag, endereco), ...(endereco ? { endereco } : {}), local: parte.local,
      codigoPeca: material ? material.codigo : null, quantidade: 1, tipo: material?.tipo ?? 'fixo', folhaEsquema: parte.posicao || null,
      fonte: 'zl', conferidoPor: null, conferidoEm: null, etiqueta: { familia: 'componente', linhas: [parte.tag] },
      ...(placa ? { aviso: `Vem montado na ${placa} (${codigo}); não é peça separada.` } : {})
    })
  }
  for (const b of blocosBotoeira) {
    const codigo = CODIGO_BLOCO[b.tipo]
    const material = porCodigo.get(codigo)
    if (material) reivindicados.add(codigo)
    const [t1, t2] = b.tipo === 'NF' ? ['1', '2'] : ['3', '4']
    const base = { local: 'Quadro', quantidade: 1, tipo: 'fixo' as const, folhaEsquema: null, fonte: 'botoeira' as const, conferidoPor: null, conferidoEm: null }
    itens.push({
      ...base, id: `bloco-${slug(b.nome)}`, tag: b.nome, descricao: `Bloco ${b.tipo} · ${b.funcao}`, bloco: 'comp-d-botoeira-inspecao', endereco: 'N2-D',
      codigoPeca: material ? codigo : null, etiqueta: { familia: 'componente', linhas: [b.nome, b.tipo] }
    }, {
      ...base, id: `bandeira-${slug(b.nome)}`, tag: `${b.nome}:${t1}-${t2}`, descricao: `Bandeiras dos terminais ${t1} e ${t2} do bloco ${b.nome}`, bloco: 'bandeiras-botoeira-inspecao',
      codigoPeca: null, etiqueta: { familia: 'fio', pontaA: { borne: t1, componente: b.nome }, pontaB: { borne: t2, componente: b.nome } }
    })
  }
  for (const d of destinosBotoeira) {
    const [bloco, terminal] = d.terminal.split(':')
    const unico = d.destinos.length === 1
    const ponta = { borne: d.destinos.map(x => x.borne).join('/'), componente: d.destinos.map(x => (unico ? x.componente : x.componente.split(/[0-9]/)[0] || x.componente)).join('/') }
    itens.push({
      id: `destino-${slug(bloco)}-${terminal}`, tag: `${d.terminal} → ${d.destinos.map(x => `${x.componente}:${x.borne}`).join(' + ')}`,
      descricao: `Bandeira de destino do terminal ${d.terminal}: vai para ${d.destinos.map(x => `${x.componente}:${x.borne}`).join(' e ')}`,
      bloco: 'destinos-botoeira-inspecao', local: 'Quadro', codigoPeca: null, quantidade: 1, tipo: 'fixo', folhaEsquema: null, fonte: 'botoeira', conferidoPor: null, conferidoEm: null,
      ...(unico ? {} : { aviso: `Terminal com dois fios: ${d.destinos.map(x => `${x.componente}:${x.borne}`).join(' e ')}. Confira o texto da bandeira.` }),
      etiqueta: { familia: 'fio', pontaA: ponta, pontaB: ponta, umaPonta: true }
    })
  }
  for (const tipo of ['NF', 'NA'] as const) {
    const precisa = blocosBotoeira.filter(b => b.tipo === tipo).length
    const tem = porCodigo.get(CODIGO_BLOCO[tipo])?.quantidade ?? 0
    if (precisa > tem) pendencias.push(`lista de materiais tem ${tem} bloco(s) ${tipo} (${CODIGO_BLOCO[tipo]}) e a botoeira pede ${precisa}`)
  }
  for (const material of porCodigo.values()) {
    if (reivindicados.has(material.codigo)) continue
    pendencias.push(`tag sem mapa: ${material.codigo}`)
    itens.push({
      id: slug(material.codigo), tag: material.codigo, descricao: material.descricao, bloco: 'material-sem-tag', local: 'Quadro',
      codigoPeca: material.codigo, quantidade: material.quantidade, tipo: material.tipo, folhaEsquema: null,
      fonte: 'csv', conferidoPor: null, conferidoEm: null, etiqueta: { familia: 'componente', linhas: [material.codigo] }
    })
  }
  itens.push(...fios.map(itemDoFio))
  itens.push(...cabos.map(itemDoCabo), ...conectoresPoco.map(itemDoPino), ...viasMaquina.flatMap(itensDaVia), ...viasPavimento.map(itemDaViaPavimento))
  return { revisao: { chave: chaveVariante(variante), variante, revisao, diagrama: 'ZL', publicadaEm: agora(), itens }, pendencias }
}

function relatorio(r: Revisao, pendencias: string[], semMarca: ReturnType<typeof linhasSemMarca>, orfas: string[]): string {
  const lista = (linhas: string[]) => (linhas.length ? linhas.map(l => `- ${l}`).join('\n') : '- nenhuma')
  return `# Relatório de conferência do catálogo ${r.chave} r${r.revisao}

Gerado por \`npm run catalogo\`. A Engenharia confere item a item antes de o catálogo valer.

## Resumo
- Itens no catálogo: ${r.itens.length}
- Itens sem código de peça: ${r.itens.filter(i => i.codigoPeca === null && i.etiqueta.familia !== 'quadro').length}
- Pendências: ${pendencias.length}

## Como resolver
Preencha \`site/catalogo/mapa-tag-codigo.json\` com \`"TAG": "CÓDIGO-VPMP"\` (o código tem de existir na lista de materiais) e rode \`npm run catalogo\` de novo.

## Pendências
${lista(pendencias)}

## Linhas do esquema ZL sem marca (o PDF não diz a tag)
${lista(semMarca.map(l => `${l.local} · ${l.significado} · ${l.posicao}`))}

## Marcas do esquema ZL sem descrição na mesma linha
${lista(orfas)}
`
}

export function conferirArquivoDaRevisao(existente: string | null, novo: string, nome: string): void {
  if (existente !== null && existente !== novo) {
    throw new Error(`${nome} já existe com outro conteúdo. Pedidos em andamento dependem dele: crie uma nova revisão em vez de reescrevê-lo.`)
  }
}

function principal() {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const opcao = (nome: string, padrao: string) => {
    const i = process.argv.indexOf(`--${nome}`)
    return i >= 0 ? process.argv[i + 1] : padrao
  }
  const csv = opcao('csv', 'C:/dev/SitesProjetos/OpenECraft/CSV/Lista de materiais QDC e fiação(ESTRUTURA).csv')
  const pdf = opcao('pdf', 'C:/dev/SitesProjetos/OpenECraft/fontes_fabricantes/inovance/diagramas-eletricos/inovance_nice3000-b-w-b4a-gbt_diagrama-eletrico-completo_19061867-ZL_A00_51folhas.pdf')
  const saida = resolve(raiz, 'catalogo')
  const variante: Variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
  const texto = execFileSync('pdftotext', ['-layout', '-f', '4', '-l', '5', pdf, '-'], { encoding: 'utf8', maxBuffer: 20_000_000 })
  const textoRaw = execFileSync('pdftotext', ['-raw', '-f', '4', '-l', '5', pdf, '-'], { encoding: 'utf8', maxBuffer: 20_000_000 })
  const arquivoExtras = resolve(raiz, 'catalogo/componentes-n2-extras.json')
  const extras = existsSync(arquivoExtras) ? JSON.parse(readFileSync(arquivoExtras, 'utf8')) as ItemPartsList[] : []
  const lidos = lerPartsList(texto)
  const partes = [...lidos, ...lerPartsListRaw(textoRaw, lidos), ...extras]
  const arquivoMapa = resolve(saida, 'mapa-tag-codigo.json')
  const mapa = existsSync(arquivoMapa) ? JSON.parse(readFileSync(arquivoMapa, 'utf8')) as Record<string, string> : {}
  const arquivoEnderecos = resolve(saida, 'mapa-endereco.json')
  const enderecos = existsSync(arquivoEnderecos) ? JSON.parse(readFileSync(arquivoEnderecos, 'utf8')) as Record<string, string> : undefined
  const arquivoFios = resolve(saida, 'fontes/fios-rev30-10.txt')
  const fios = existsSync(arquivoFios) ? lerFios(readFileSync(arquivoFios, 'utf8')) : []
  const arquivoBlocos = resolve(saida, 'fontes/botoeira-inspecao-blocos.txt')
  const blocosBotoeira = existsSync(arquivoBlocos) ? lerBlocosBotoeira(readFileSync(arquivoBlocos, 'utf8')) : []
  const arquivoDestinos = resolve(saida, 'fontes/botoeira-inspecao-destinos.txt')
  const destinosBotoeira = existsSync(arquivoDestinos) ? lerDestinosBotoeira(readFileSync(arquivoDestinos, 'utf8'), blocosBotoeira) : []
  const arquivoCabos = resolve(saida, 'fontes/cabos-pp.json')
  const cabos = existsSync(arquivoCabos) ? JSON.parse(readFileSync(arquivoCabos, 'utf8')) as CaboPP[] : []
  const arquivoPoco = resolve(saida, 'fontes/conectores-poco.txt')
  const conectoresPoco = existsSync(arquivoPoco) ? lerConectoresPoco(readFileSync(arquivoPoco, 'utf8')) : []
  const arquivoVias = resolve(saida, 'fontes/vias-maquina.json')
  const viasMaquina = existsSync(arquivoVias) ? JSON.parse(readFileSync(arquivoVias, 'utf8')) as ViaMaquina[] : []
  const arquivoPavimento = resolve(saida, 'fontes/vias-pavimento.json')
  const viasPavimento = existsSync(arquivoPavimento) ? JSON.parse(readFileSync(arquivoPavimento, 'utf8')) as ViaPavimento[] : []
  const materiais = lerListaMateriais(new TextDecoder('windows-1252').decode(readFileSync(csv)), '7,5KW/220V')
  const { revisao, pendencias } = montarRevisao({ variante, materiais, partes, mapa, enderecos, fios, blocosBotoeira, destinosBotoeira, cabos, conectoresPoco, viasMaquina, viasPavimento, revisao: Number(opcao('revisao', '21')) })
  validarCatalogo({ revisoes: [revisao] })
  mkdirSync(resolve(saida, 'fontes'), { recursive: true })
  const escrever = (nome: string, conteudo: string) => writeFileSync(resolve(saida, nome), conteudo, 'utf8')
  escrever(`${revisao.chave}.r${revisao.revisao}.json`, JSON.stringify({ revisoes: [revisao] }, null, 2) + '\n')
  escrever('fontes/zl-parts-list.json', JSON.stringify({ itens: partes, linhasSemMarca: linhasSemMarca(texto), marcasSemDescricao: marcasSemDescricao(texto) }, null, 2) + '\n')
  escrever('relatorio-pendencias.md', relatorio(revisao, pendencias, linhasSemMarca(texto), marcasSemDescricao(texto)))
  if (!existsSync(arquivoMapa)) escrever('mapa-tag-codigo.json', '{}\n')
  console.log(`Catálogo ${revisao.chave} r${revisao.revisao}: ${revisao.itens.length} itens, ${pendencias.length} pendências.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal()
