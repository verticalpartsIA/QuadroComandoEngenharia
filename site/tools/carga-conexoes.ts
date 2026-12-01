// Carga do modelo de conexões: valida um arquivo JSON e gera o SQL. Não se conecta a banco nenhum.
//   node tools/carga-conexoes.ts <entrada.json> <saida.sql>
// O repositório é público: a entrada e o SQL com a lista real ficam fora dele.
// Os textos entram exatamente como vieram: a ferramenta não corrige, não apara e não completa nada.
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

function semPontas(valor: unknown, onde: string): string {
  const t = preenchido(valor, onde)
  return t === t.trim() ? t : falhar(onde, `sobra espaço nas pontas de "${t}"`)
}

function inteiro(valor: unknown, min: number, max: number, onde: string): number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= min && valor <= max
    ? valor
    : falhar(onde, `deve ser um número inteiro de ${min} a ${max}`)
}

function simNao(valor: unknown, onde: string): boolean {
  return typeof valor === 'boolean' ? valor : falhar(onde, 'deve ser true ou false')
}

// Aspas simples dobradas bastam: com standard_conforming_strings a barra é um caractere comum.
const sql = (valor: string): string => `'${valor.replaceAll("'", "''")}'`

/** Campos de ligação: todos obrigatórios, porque linha com ponta vazia não serve para montar. */
const LIGACAO = ['rede', 'orig', 'borne_orig', 'term_orig', 'dest', 'borne_dest', 'term_dest', 'cor'] as const
const CAMPOS_LINHA = ['tag', ...LIGACAO, 'mm2', 'corte', 'obs_manual', 'perigo', 'alerta']

/** Começo de todo SQL gerado. É por ele que uma saída anterior é reconhecida. */
const CABECALHO = ['-- carga-conexoes', 'begin;', 'set local standard_conforming_strings = on;', ''].join('\n')

/** Lança, citando o item, se qualquer coisa estiver fora das regras. */
export function gerarSql(entrada: unknown): string {
  const raiz = objeto(entrada, 'entrada', ['modelo', 'blocos'])
  const m = objeto(raiz.modelo, 'modelo', ['nome', 'titulo', 'subtitulo', 'rodape'])
  const nome = semPontas(m.nome, 'modelo.nome')
  // o nome vai dentro de um bloco "do $carga$ ... $carga$"
  if (nome.includes('$')) falhar('modelo.nome', 'não pode ter "$"')
  const modelo = {
    nome,
    titulo: texto(m.titulo ?? '', 'modelo.titulo'),
    subtitulo: texto(m.subtitulo ?? '', 'modelo.subtitulo'),
    rodape: texto(m.rodape ?? '', 'modelo.rodape'),
  }

  const blocos: Objeto[] = []
  const linhas: Objeto[] = []
  const tags = new Set<string>()
  const lidos = lista(raiz.blocos, 'blocos')
  if (!lidos.length) falhar('blocos', 'a carga precisa de ao menos um bloco')
  lidos.forEach((item, i) => {
    let onde = `blocos[${i}]`
    const b = objeto(item, onde, ['numero', 'titulo', 'regra', 'gate', 'linhas'])
    const numero = inteiro(b.numero, 1, 32767, `${onde}.numero`)
    onde += ` (bloco ${numero})`
    if (blocos.some((x) => x.numero === numero)) falhar(onde, `bloco ${numero} repetido`)
    blocos.push({
      numero,
      titulo: texto(b.titulo ?? '', `${onde}.titulo`),
      regra: texto(b.regra ?? '', `${onde}.regra`),
      gate: texto(b.gate ?? '', `${onde}.gate`),
    })
    const doBloco = lista(b.linhas, `${onde}.linhas`)
    if (!doBloco.length) falhar(onde, 'o bloco precisa de ao menos uma linha')
    doBloco.forEach((dado, j) => {
      let aqui = `blocos[${i}].linhas[${j}]`
      const tagLida = (dado as Objeto | null)?.tag
      if (typeof tagLida === 'string') aqui += ` (${tagLida})`
      const l = objeto(dado, aqui, CAMPOS_LINHA)
      const tag = semPontas(l.tag, `blocos[${i}].linhas[${j}].tag`)
      if (tags.has(tag)) falhar(aqui, `tag "${tag}" repetida`)
      tags.add(tag)
      const nova: Objeto = { bloco: numero, ordem: j + 1, tag }
      for (const c of LIGACAO) nova[c] = preenchido(l[c], `${aqui}.${c}`)
      const mm2 = l.mm2
      nova.mm2 = typeof mm2 === 'number' && Number.isFinite(mm2) && mm2 > 0
        ? mm2
        : falhar(`${aqui}.mm2`, 'deve ser um número maior que zero')
      // texto como na lista ("73" ou "84→95"): é dele que a página tira os metros
      nova.corte = preenchido(l.corte, `${aqui}.corte`)
      nova.obs_manual = texto(l.obs_manual ?? '', `${aqui}.obs_manual`)
      nova.perigo = simNao(l.perigo ?? false, `${aqui}.perigo`)
      nova.alerta = simNao(l.alerta ?? false, `${aqui}.alerta`)
      linhas.push(nova)
    })
  })

  // O JSON vai uma vez só; cada tabela o expande com jsonb_to_recordset.
  const dados = sql(JSON.stringify({ modelo, blocos, linhas }))
  return CABECALHO + [
    // Mensagem clara antes de tudo; o nome único da tabela recusaria do mesmo jeito.
    `do $carga$ begin
  if exists (select 1 from public.conexoes_modelos where nome = ${sql(nome)}) then
    raise exception 'já existe um modelo de conexões com este nome; nada foi gravado';
  end if;
end $carga$;`,
    `with d (j) as (select ${dados}::jsonb),
m as (
  insert into public.conexoes_modelos (nome, titulo, subtitulo, rodape, vigente)
  select x.nome, x.titulo, x.subtitulo, x.rodape, false
  from d, jsonb_to_record(d.j -> 'modelo') as x (nome text, titulo text, subtitulo text, rodape text)
  returning id
),
-- um CTE que grava roda inteiro mesmo sem ser citado; a chave das linhas para os blocos é conferida no fim do comando
b as (
  insert into public.conexoes_blocos (modelo_id, numero, titulo, regra, gate)
  select m.id, x.numero, x.titulo, x.regra, x.gate
  from m, d, jsonb_to_recordset(d.j -> 'blocos') as x (numero smallint, titulo text, regra text, gate text)
  returning numero
)
insert into public.conexoes_linhas (modelo_id, bloco, ordem, tag, rede, orig, borne_orig, term_orig, dest,
  borne_dest, term_dest, cor, mm2, corte, obs_manual, perigo, alerta)
select m.id, x.bloco, x.ordem, x.tag, x.rede, x.orig, x.borne_orig, x.term_orig, x.dest,
  x.borne_dest, x.term_dest, x.cor, x.mm2, x.corte, x.obs_manual, x.perigo, x.alerta
from m, d, jsonb_to_recordset(d.j -> 'linhas') as x (bloco smallint, ordem int, tag text, rede text, orig text,
  borne_orig text, term_orig text, dest text, borne_dest text, term_dest text, cor text, mm2 numeric, corte text,
  obs_manual text, perigo boolean, alerta boolean);`,
    // Dois comandos: o índice de vigente único não aceitaria dois vigentes nem por um instante.
    `update public.conexoes_modelos set vigente = false where vigente and nome <> ${sql(nome)};`,
    `update public.conexoes_modelos set vigente = true where nome = ${sql(nome)};`,
    'commit;',
    '',
  ].join('\n')
}

/** UTF-8 estrito: um arquivo em Latin-1 viraria "�" calado no SQL. A marca BOM continua aceita. */
export function lerEntrada(bytes: Uint8Array): unknown {
  let textoLido: string
  try {
    textoLido = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('A entrada não é UTF-8 válido. Grave o arquivo como UTF-8 e rode de novo.')
  }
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
    if (!entrada || !saida) throw new Error('Uso: node tools/carga-conexoes.ts <entrada.json> <saida.sql>')
    if (mesmoArquivo(entrada, saida)) throw new Error('Entrada e saída são o mesmo arquivo: a entrada seria apagada.')
    if (!/\.sql$/i.test(saida)) throw new Error(`A saída deve terminar em .sql: ${saida}`)
    if (existsSync(saida) && !ehSaidaAnterior(saida)) {
      throw new Error(`${saida} já existe e não é uma saída desta ferramenta; ele não foi alterado.`)
    }
    // Daqui em diante, qualquer falha apaga a saída antiga: no lugar, ela passaria por resultado desta execução.
    podeApagarSaida = true
    writeFileSync(saida, gerarSql(lerEntrada(readFileSync(entrada))))
    console.log(`SQL gravado em ${saida}. Nada foi aplicado no banco.`)
  } catch (erro) {
    if (podeApagarSaida) {
      try {
        if (existsSync(saida) && ehSaidaAnterior(saida)) rmSync(saida)
      } catch {
        console.error(`Atenção: não foi possível apagar ${saida}; ele NÃO é resultado desta execução.`)
      }
    }
    console.error((erro as Error).message)
    process.exitCode = 1
  }
}
