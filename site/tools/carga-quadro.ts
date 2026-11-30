// Carga do quadro: valida um arquivo JSON e gera o SQL. Não se conecta a banco nenhum.
//   node tools/carga-quadro.ts <entrada.json> <saida.sql>
// O repositório é público: a entrada e o SQL com a fiação real ficam fora dele.
// Nada entra confirmado. A confirmação é feita pelo administrador, ligação por ligação.
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Objeto = Record<string, unknown>

const falhar = (onde: string, motivo: string): never => {
  throw new Error(`${onde}: ${motivo}`)
}

/** Campo desconhecido é erro: um nome digitado errado seria ignorado e o valor trocado pelo padrão. */
function objeto(valor: unknown, onde: string, campos: string[]): Objeto {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) falhar(onde, 'deve ser um objeto')
  const estranho = Object.keys(valor as Objeto).find((c) => !campos.includes(c))
  if (estranho !== undefined) falhar(onde, `campo não aceito: "${estranho}"`)
  return valor as Objeto
}

function lista(valor: unknown, onde: string): unknown[] {
  return Array.isArray(valor) ? valor : falhar(onde, 'deve ser uma lista')
}

// O Postgres não guarda o caractere nulo.
function texto(valor: unknown, onde: string): string {
  return typeof valor === 'string' && !valor.includes('\0') ? valor : falhar(onde, 'deve ser um texto')
}

function preenchido(valor: unknown, onde: string): string {
  const t = texto(valor, onde)
  return t.trim() ? t : falhar(onde, 'é obrigatório')
}

/** Código e apelido são uma palavra só, porque a busca separa o termo nos espaços. */
function palavra(valor: unknown, onde: string): string {
  const t = texto(valor, onde)
  return /^\S+$/.test(t) ? t : falhar(onde, `deve ser uma palavra só, sem espaços: "${t}"`)
}

function umDe(valor: unknown, opcoes: string[], onde: string): string {
  return typeof valor === 'string' && opcoes.includes(valor)
    ? valor
    : falhar(onde, `"${String(valor)}" não é aceito; use ${opcoes.join(', ')}`)
}

function inteiro(valor: unknown, min: number, max: number, onde: string): number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= min && valor <= max
    ? valor
    : falhar(onde, `deve ser um número inteiro de ${min} a ${max}`)
}

const opcional = <T>(valor: unknown, ler: (v: unknown) => T): T | null =>
  valor === undefined || valor === null ? null : ler(valor)

// Aspas simples dobradas bastam: com standard_conforming_strings (padrão do Postgres) a barra é um caractere comum.
const sql = (valor: string | number | null): string =>
  valor === null ? 'null' : typeof valor === 'number' ? String(valor) : `'${valor.replaceAll("'", "''")}'`

const vetor = (itens: (string | number)[], tipo: 'text' | 'smallint') =>
  `array[${itens.map(sql).join(', ')}]::${tipo}[]`

const idComponente = (codigo: string) => `(select id from public.quadro_componentes where codigo = ${sql(codigo)})`

const idBorne = (codigo: string, marcacao: string) =>
  `(select b.id from public.quadro_bornes b join public.quadro_componentes c on c.id = b.componente_id
    where c.codigo = ${sql(codigo)} and b.marcacao = ${sql(marcacao)})`

/** Começo de todo SQL gerado. É por ele que uma saída anterior é reconhecida. */
const CABECALHO = ['begin;', 'set local standard_conforming_strings = on;', ''].join('\n')

/** Lança, citando o item, se qualquer coisa estiver fora das regras. */
export function gerarSql(entrada: unknown): string {
  const raiz = objeto(entrada, 'entrada', ['componentes', 'ligacoes', 'textos', 'referencias'])
  const comandos: string[] = []
  /** Código do componente e as marcações dos bornes dele. */
  const cadastro = new Map<string, Set<string>>()

  const componentes = lista(raiz.componentes, 'componentes')
  // Sem componente novo, nada impediria repetir a carga e duplicar as referências.
  if (!componentes.some((c) => (c as Objeto | null)?.existente !== true))
    falhar('componentes', 'a carga precisa de ao menos um componente novo')
  componentes.forEach((item, i) => {
    let onde = `componentes[${i}]`
    // "existente": o componente já está no banco e só ganha bornes novos.
    const existente = (item as Objeto | null)?.existente === true
    const c = objeto(
      item,
      onde,
      existente ? ['codigo', 'existente', 'bornes'] : ['codigo', 'nome', 'tipo_desenho', 'niveis', 'apelidos', 'bornes'],
    )
    const codigo = palavra(c.codigo, `${onde}.codigo`)
    onde += ` (${codigo})`
    if (cadastro.has(codigo)) falhar(onde, `componente "${codigo}" repetido`)
    if (existente) {
      if (!lista(c.bornes, `${onde}.bornes`).length) falhar(onde, 'componente existente precisa de ao menos um borne novo')
    } else {
      const nome = preenchido(c.nome, `${onde}.nome`)
      const tipo = umDe(c.tipo_desenho, ['contatos', 'conector', 'equipamento', 'carga'], `${onde}.tipo_desenho`)
      const niveis = lista(c.niveis, `${onde}.niveis`).map((n) => inteiro(n, 1, 15, `${onde}.niveis`))
      const apelidos = lista(c.apelidos ?? [], `${onde}.apelidos`).map((a) => palavra(a, `${onde}.apelidos`))
      comandos.push(
        `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis, apelidos)
    values (${sql(codigo)}, ${sql(nome)}, ${sql(tipo)}, ${vetor(niveis, 'smallint')}, ${vetor(apelidos, 'text')});`,
      )
    }

    const marcacoes = new Set<string>()
    const posicoes = new Set<string>()
    cadastro.set(codigo, marcacoes)
    lista(c.bornes, `${onde}.bornes`).forEach((dado, j) => {
      const aqui = `${onde}.bornes[${j}]`
      const b = objeto(dado, aqui, ['marcacao', 'par', 'lado', 'rotulo'])
      const rotulo = texto(b.rotulo ?? '', `${aqui}.rotulo`).trim()
      const marcacao = preenchido(b.marcacao, `${aqui}.marcacao`)
      if (marcacao !== marcacao.trim()) falhar(`${aqui}.marcacao`, `sobra espaço em "${marcacao}"`)
      const par = inteiro(b.par, 0, 32767, `${aqui}.par`)
      const lado = inteiro(b.lado, 0, 1, `${aqui}.lado`)
      if (marcacoes.has(marcacao)) falhar(aqui, `borne "${codigo} ${marcacao}" repetido`)
      if (posicoes.has(`${par}/${lado}`)) {
        falhar(aqui, `borne "${codigo} ${marcacao}" na posição de outro (par ${par}, lado ${lado})`)
      }
      marcacoes.add(marcacao)
      posicoes.add(`${par}/${lado}`)
      comandos.push(
        // componente inexistente vira componente_id nulo: o banco recusa e a transação inteira cai
        `insert into public.quadro_bornes (componente_id, marcacao, par, lado, rotulo)
  values (${idComponente(codigo)}, ${sql(marcacao)}, ${par}, ${lado}, ${sql(rotulo)});`,
      )
    })
  })

  /** "CÓDIGO MARCAÇÃO", separado no primeiro espaço. Só vale borne deste arquivo. */
  const borne = (referencia: string, onde: string) => {
    const corte = referencia.indexOf(' ')
    const codigo = referencia.slice(0, corte)
    const marcacao = referencia.slice(corte + 1)
    if (corte < 0 || !cadastro.get(codigo)?.has(marcacao)) falhar(onde, `borne "${referencia}" não existe`)
    return idBorne(codigo, marcacao)
  }

  lista(raiz.ligacoes, 'ligacoes').forEach((item, i) => {
    let onde = `ligacoes[${i}]`
    const l = objeto(item, onde, [
      'a', 'b', 'tipo', 'fechado_em', 'cor', 'secao_mm2', 'comprimento_cm', 'numero_lista', 'situacao', 'fonte', 'nota',
    ])
    const a = texto(l.a, `${onde}.a`)
    const b = texto(l.b, `${onde}.b`)
    onde += ` (${a} → ${b})`
    const idA = borne(a, onde)
    const idB = borne(b, onde)
    if (a === b) falhar(onde, `liga o borne "${a}" nele mesmo`)
    const tipo = umDe(l.tipo, ['fio', 'jumper', 'trilha', 'contato'], `${onde}.tipo`)
    const fechadoEm = lista(l.fechado_em ?? [], `${onde}.fechado_em`).map((e) =>
      umDe(e, ['viagem', 'parado', 'resgate'], `${onde}.fechado_em`),
    )
    if ((tipo === 'contato') !== fechadoEm.length > 0) {
      falhar(`${onde}.fechado_em`, 'obrigatório em contato e não aceito nos outros tipos')
    }
    // Só o padrão vale para campo ausente; qualquer outro pedido, inclusive "confirmada", é recusado.
    const situacao = umDe(
      l.situacao === undefined ? 'a_conferir' : l.situacao,
      ['a_conferir', 'em_conflito'],
      `${onde}.situacao`,
    )
    const fonte = preenchido(l.fonte, `${onde}.fonte`)
    const nota = texto(l.nota ?? '', `${onde}.nota`)
    // Como no editor: sem espaço nas pontas, para a busca e a comparação acharem a mesma cor.
    const cor = opcional(l.cor, (v) => preenchido(v, `${onde}.cor`).trim())
    const secao = opcional(l.secao_mm2, (v) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0
        ? v
        : falhar(`${onde}.secao_mm2`, 'deve ser um número maior que zero'),
    )
    const comprimento = opcional(l.comprimento_cm, (v) => inteiro(v, 1, 2147483647, `${onde}.comprimento_cm`))
    // O editor do administrador só aceita número maior que zero.
    const numero = opcional(l.numero_lista, (v) => inteiro(v, 1, 2147483647, `${onde}.numero_lista`))
    comandos.push(
      `with nova as (
  insert into public.quadro_ligacoes
    (borne_a, borne_b, tipo, fechado_em, cor, secao_mm2, comprimento_cm, numero_lista, situacao)
  values (${idA}, ${idB}, ${sql(tipo)}, ${vetor(fechadoEm, 'text')}, ${sql(cor)}, ${sql(secao)}, ${sql(comprimento)}, ${sql(numero)}, ${sql(situacao)})
  returning id
)
insert into public.quadro_ligacao_notas (ligacao_id, fonte, nota)
  select id, ${sql(fonte)}, ${sql(nota)} from nova;`,
    )
  })

  const alvos = new Set<string>()
  lista(raiz.textos, 'textos').forEach((item, i) => {
    let onde = `textos[${i}]`
    const t = objeto(item, onde, ['alvo', 'texto'])
    const alvo = texto(t.alvo, `${onde}.alvo`)
    onde += ` (${alvo})`
    // Código não tem espaço: com espaço o alvo é um borne, sem espaço é um componente.
    const doBorne = alvo.includes(' ')
    if (!doBorne && !cadastro.has(alvo)) falhar(onde, `componente "${alvo}" não existe`)
    const id = doBorne ? borne(alvo, onde) : idComponente(alvo)
    if (alvos.has(alvo)) falhar(onde, `texto repetido para "${alvo}"`)
    alvos.add(alvo)
    // Sem situação: o texto nasce a_conferir, o padrão da tabela.
    comandos.push(
      `insert into public.quadro_textos (${doBorne ? 'borne_id' : 'componente_id'}, texto)
  values (${id}, ${sql(preenchido(t.texto, `${onde}.texto`))});`,
    )
  })

  lista(raiz.referencias, 'referencias').forEach((item, i) => {
    const onde = `referencias[${i}]`
    const r = objeto(item, onde, ['nivel', 'tipo', 'documento', 'pagina', 'descricao'])
    const nivel = inteiro(r.nivel, 1, 15, `${onde}.nivel`)
    const tipo = umDe(r.tipo, ['desenho', 'manual'], `${onde}.tipo`)
    const documento = preenchido(r.documento, `${onde}.documento`)
    const pagina = preenchido(r.pagina, `${onde}.pagina`)
    const descricao = texto(r.descricao ?? '', `${onde}.descricao`)
    comandos.push(
      `insert into public.quadro_referencias (nivel, tipo, documento, pagina, descricao)
  values (${nivel}, ${sql(tipo)}, ${sql(documento)}, ${sql(pagina)}, ${sql(descricao)});`,
    )
  })

  // Uma transação só: um código que já exista viola a unicidade e nada é gravado.
  return CABECALHO + [...comandos, 'commit;', ''].join('\n')
}

/** UTF-8 estrito: um arquivo em Latin-1 viraria "�" calado no SQL. A marca BOM continua aceita. */
export function lerEntrada(bytes: Uint8Array): unknown {
  let textoLido: string
  try {
    textoLido = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('A entrada não é UTF-8 válido. Grave o arquivo como UTF-8 e rode de novo.')
  }
  // O TextDecoder já tira a BOM; a troca fica para o caso de ela vir repetida por algum editor.
  return JSON.parse(textoLido.replace(/^﻿/, ''))
}

/** O mesmo arquivo por outro caminho (maiúsculas no Windows, "..", atalho) também conta. */
function mesmoArquivo(a: string, b: string): boolean {
  const [ra, rb] = [resolve(a), resolve(b)]
  if (process.platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb) return true
  if (!existsSync(ra) || !existsSync(rb)) return false
  const [sa, sb] = [statSync(ra, { bigint: true }), statSync(rb, { bigint: true })]
  return sa.dev === sb.dev && sa.ino === sb.ino && sa.ino !== 0n
}

/** Só um arquivo .sql com o cabeçalho exato pode ser sobrescrito ou apagado. */
const ehSaidaAnterior = (caminho: string): boolean =>
  /\.sql$/i.test(caminho) && readFileSync(caminho).subarray(0, Buffer.byteLength(CABECALHO)).equals(Buffer.from(CABECALHO))

if (import.meta.main) {
  const [entrada, saida] = process.argv.slice(2)
  let podeApagarSaida = false
  try {
    if (!entrada || !saida) throw new Error('Uso: node tools/carga-quadro.ts <entrada.json> <saida.sql>')
    if (mesmoArquivo(entrada, saida)) throw new Error('Entrada e saída são o mesmo arquivo: a entrada seria apagada.')
    // Argumentos trocados ou saída errada não podem custar um arquivo: recusa antes de ler ou gravar.
    if (!/\.sql$/i.test(saida)) throw new Error(`A saída deve terminar em .sql: ${saida}`)
    if (existsSync(saida) && !ehSaidaAnterior(saida)) {
      throw new Error(`${saida} já existe e não é uma saída desta ferramenta; ele não foi alterado.`)
    }
    // Daqui em diante, qualquer falha apaga a saída antiga: no lugar, ela passaria por resultado desta execução.
    podeApagarSaida = true
    const resultado = gerarSql(lerEntrada(readFileSync(entrada)))
    writeFileSync(saida, resultado)
    console.log(`SQL gravado em ${saida}. Nada foi aplicado no banco.`)
  } catch (erro) {
    if (podeApagarSaida) {
      try {
        // Conferido de novo na hora de apagar.
        if (existsSync(saida) && ehSaidaAnterior(saida)) rmSync(saida)
      } catch {
        console.error(`Atenção: não foi possível apagar ${saida}; ele NÃO é resultado desta execução.`)
      }
    }
    console.error((erro as Error).message)
    process.exitCode = 1
  }
}
