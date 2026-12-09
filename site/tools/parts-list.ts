// Lê o texto de `pdftotext -layout` das folhas /3 e /3.a (Parts list) do esquema ZL 19061867.
// Só devolve linhas inequívocas (marca, local, significado e posição na mesma linha).
// O que o PDF deixa ambíguo vai para `linhasSemMarca` e `marcasSemDescricao`, para a Engenharia conferir.

export type ItemPartsList = { tag: string; local: string; significado: string; posicao: string }

const LOCAIS = new Set(['External', 'Power box', 'Machine room', 'Car', 'Control cabinat', 'Hoistway'])
const POSICAO = /^\/[\d.a-z]+:[A-Z](\s*;\s*\/[\d.a-z]+:[A-Z])*$/
const MARCA = /^[A-Za-z][A-Za-z0-9._/-]*$/
const CABECALHO = new Set(['Mark', 'Location', 'Meaning', 'Schematic / position'])
const CARIMBO = /^(Version|Date|Previous page|New filing|Approval)\b/

// O PDF às vezes cola o local ao significado com um espaço só ("Control cabinat Brake contactor").
function separarLocal(token: string): string[] {
  for (const local of LOCAIS) {
    if (token.startsWith(local + ' ') && token.length > local.length + 1) return [local, token.slice(local.length + 1).trim()]
  }
  return [token]
}

type Linha = { linha: string; itens: ItemPartsList[]; semMarca: Omit<ItemPartsList, 'tag'>[]; orfas: string[] }

function lerLinha(linha: string): Linha {
  const resultado: Linha = { linha, itens: [], semMarca: [], orfas: [] }
  if (CARIMBO.test(linha.trim())) return resultado
  const tokens = linha.trim().split(/\s{2,}/).filter(token => token && !CABECALHO.has(token)).flatMap(separarLocal)
  const usados = new Set<number>()
  for (let i = 0; i < tokens.length; i++) {
    if (!LOCAIS.has(tokens[i]) || usados.has(i)) continue
    let fim = i + 1
    while (fim < tokens.length && !POSICAO.test(tokens[fim])) fim++
    if (fim >= tokens.length) continue // sem posição na linha: nota de rodapé, não é item
    const significado = tokens.slice(i + 1, fim).join(' ')
    const posicao = tokens[fim].replace(/\s+/g, '')
    const anterior = i > 0 && !usados.has(i - 1) && MARCA.test(tokens[i - 1]) && !POSICAO.test(tokens[i - 1]) ? i - 1 : -1
    for (let k = anterior < 0 ? i : anterior; k <= fim; k++) usados.add(k)
    if (anterior >= 0 && significado) resultado.itens.push({ tag: tokens[anterior], local: tokens[i], significado, posicao })
    else resultado.semMarca.push({ local: tokens[i], significado, posicao })
  }
  tokens.forEach((token, i) => {
    if (!usados.has(i) && MARCA.test(token) && !LOCAIS.has(token)) resultado.orfas.push(token)
  })
  return resultado
}

const linhas = (texto: string) => texto.split(/\r?\n/).map(lerLinha)

export function lerPartsList(texto: string): ItemPartsList[] {
  return linhas(texto).flatMap(l => l.itens)
}

export function linhasSemMarca(texto: string): Omit<ItemPartsList, 'tag'>[] {
  return linhas(texto).flatMap(l => l.semMarca)
}

export function marcasSemDescricao(texto: string): string[] {
  return linhas(texto).flatMap(l => l.orfas)
}

// O modo layout do pdftotext perde linhas em que o PDF cola marca e local (BY, CID). O modo -raw as entrega
// inteiras numa linha só: "BY Control cabinat Brake contactor /17.3:D". Devolve só o que o modo layout não achou.
export function lerPartsListRaw(textoRaw: string, jaLidos: ItemPartsList[]): ItemPartsList[] {
  const achados: ItemPartsList[] = []
  for (const linha of textoRaw.split(/\r?\n/)) {
    const m = linha.trim().match(/^(\S+) (External|Power box|Machine room|Car|Control cabinat|Hoistway) (.+?) (\/[\d.a-z]+:[A-Z])$/)
    if (!m || !MARCA.test(m[1]) || CABECALHO.has(m[1])) continue
    const [, tag, local, significado, posicao] = m
    if ([...jaLidos, ...achados].some(i => i.tag === tag && i.local === local)) continue
    achados.push({ tag, local, significado, posicao })
  }
  return achados
}
