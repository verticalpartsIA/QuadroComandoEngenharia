// Ferramenta de carga do modelo de conexões. Os dados são inventados: a lista real não entra no repositório.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'
import { gerarSql } from '../tools/carga-conexoes.ts'

const linha = (tag: string, extra: object = {}) => ({
  tag, rede: 'R1', orig: 'AA', borne_orig: '1', term_orig: 'Tubular', dest: 'BB', borne_dest: '2',
  term_dest: 'Tubular', cor: 'PT', mm2: 0.75, corte: '40', obs_manual: 'obs inventada', perigo: false, alerta: false,
  ...extra,
})

const exemplo = (nome = 'modelo AA'): any => ({
  modelo: { nome, titulo: 'Título inventado', subtitulo: 'Subtítulo inventado', rodape: 'Rodapé inventado' },
  blocos: [
    {
      numero: 1, titulo: 'Bloco AA', regra: 'regra inventada', gate: 'gate inventado',
      linhas: [linha('#AA3'), linha('#AA1', { corte: '84→95', perigo: true }), linha('#AA2', { mm2: 6 })],
    },
    {
      numero: 2, titulo: 'Bloco BB', regra: '', gate: '',
      linhas: [
        linha('#BB1', { alerta: true, obs_manual: `aspas 'simples' e "duplas", barra \\ e \\n literal; 🚨 ⚠ → ↔` }),
        linha('#BB2', { orig: "D'AA", rede: '—' }),
      ],
    },
  ],
})

const com = (mudar: (e: any) => void) => {
  const e = exemplo()
  mudar(e)
  return e
}

/** gerarSql tem de lançar, e a mensagem tem de citar cada trecho. */
const recusa = (mudar: (e: any) => void, ...trechos: string[]) => {
  let mensagem = ''
  try {
    gerarSql(com(mudar))
  } catch (erro) {
    mensagem = (erro as Error).message
  }
  expect(mensagem !== '').toBe(true)
  expect(trechos.filter((t) => !mensagem.includes(t)).map((t) => `falta "${t}" em "${mensagem}"`)).toEqual([])
}

describe('carga do modelo de conexões: validação', () => {
  it('aceita o exemplo', () => {
    expect(typeof gerarSql(exemplo())).toBe('string')
  })

  it('campo desconhecido é erro, em qualquer nível', () => {
    recusa((e) => (e.extra = 1), 'entrada', 'extra')
    recusa((e) => (e.modelo.vigente = true), 'modelo', 'vigente')
    recusa((e) => (e.blocos[1].subtitulo = 'x'), 'blocos[1]', 'subtitulo')
    recusa((e) => (e.blocos[0].linhas[1].mm = 0.75), 'blocos[0].linhas[1]', '#AA1', '"mm"')
    recusa((e) => (e.blocos[0].linhas[0].ordem = 1), '#AA3', 'ordem')
  })

  it('tag repetida, mesmo em outro bloco, é erro', () => {
    recusa((e) => (e.blocos[1].linhas[0].tag = '#AA2'), 'blocos[1].linhas[0]', '#AA2', 'repetida')
  })

  it('tag vazia ou com espaço nas pontas é erro', () => {
    recusa((e) => (e.blocos[0].linhas[0].tag = ' '), 'blocos[0].linhas[0].tag')
    recusa((e) => (e.blocos[0].linhas[0].tag = '#AA3 '), 'blocos[0].linhas[0].tag', 'espaço')
  })

  it.each([0, -1, '0.75', null, Number.NaN, Number.POSITIVE_INFINITY])('mm2 %s é recusado', (mm2) => {
    recusa((e) => (e.blocos[0].linhas[2].mm2 = mm2), '#AA2', 'mm2')
  })

  it('campo de ligação que falta ou vem vazio é erro', () => {
    recusa((e) => delete e.blocos[0].linhas[0].dest, '#AA3', 'dest')
    recusa((e) => (e.blocos[0].linhas[0].borne_orig = '  '), '#AA3', 'borne_orig')
    recusa((e) => (e.blocos[0].linhas[0].corte = 40), '#AA3', 'corte', 'texto')
  })

  it('perigo e alerta só aceitam verdadeiro ou falso', () => {
    recusa((e) => (e.blocos[0].linhas[0].perigo = 'sim'), '#AA3', 'perigo')
    recusa((e) => (e.blocos[0].linhas[0].alerta = 1), '#AA3', 'alerta')
  })

  it('caractere nulo é recusado', () => {
    recusa((e) => (e.blocos[0].linhas[0].obs_manual = 'a\0b'), '#AA3', 'obs_manual')
  })

  it('bloco: número repetido, fora da faixa ou sem linhas é erro', () => {
    recusa((e) => (e.blocos[1].numero = 1), 'blocos[1]', 'repetido')
    recusa((e) => (e.blocos[1].numero = 0), 'blocos[1].numero')
    recusa((e) => (e.blocos[1].numero = 1.5), 'blocos[1].numero')
    recusa((e) => (e.blocos[1].linhas = []), 'blocos[1]', 'linha')
    recusa((e) => (e.blocos = []), 'blocos')
  })

  it('nome do modelo é obrigatório, sem espaço nas pontas e sem cifrão', () => {
    recusa((e) => (e.modelo.nome = ' '), 'modelo.nome')
    recusa((e) => (e.modelo.nome = ' modelo'), 'modelo.nome')
    recusa((e) => (e.modelo.nome = 'mo$delo'), 'modelo.nome')
  })

  it('o JSON vai uma vez só no SQL', () => {
    const sql = gerarSql(exemplo())
    expect(sql.split('obs inventada').length - 1).toBe(4)
    expect(sql.includes('jsonb_to_recordset')).toBe(true)
  })
})

let banco: Banco
const linhas = async (sql: string) => (await banco.db.query<Record<string, unknown>>(sql)).rows

/** Aplica como o editor SQL faria. Em caso de erro, encerra a transação abortada. */
const aplicar = async (sql: string) => {
  try {
    await banco.db.exec(sql)
  } catch (erro) {
    await banco.db.exec('rollback')
    throw erro
  }
}

const foto = async () => ({
  modelos: await linhas('select id, nome, vigente from public.conexoes_modelos order by id'),
  blocos: await linhas('select * from public.conexoes_blocos order by id'),
  linhas: await linhas('select * from public.conexoes_linhas order by id'),
})

describe('carga do modelo de conexões: no banco', () => {
  beforeAll(async () => {
    banco = await criarBanco()
    // um modelo anterior, vigente, para ver a troca
    await banco.db.exec(`insert into public.conexoes_modelos (nome, vigente) values ('modelo antigo', true)`)
  })

  it('cria modelo, blocos e linhas na ordem do arquivo e troca o vigente', async () => {
    await aplicar(gerarSql(exemplo()))
    expect(await linhas('select nome, vigente from public.conexoes_modelos order by id')).toEqual([
      { nome: 'modelo antigo', vigente: false },
      { nome: 'modelo AA', vigente: true },
    ])
    const [m] = await linhas(`select * from public.conexoes_modelos where nome = 'modelo AA'`)
    expect(m).toMatchObject({ titulo: 'Título inventado', subtitulo: 'Subtítulo inventado', rodape: 'Rodapé inventado' })
    expect(await linhas(`select numero, titulo, regra, gate from public.conexoes_blocos where modelo_id = ${m.id} order by numero`))
      .toEqual([
        { numero: 1, titulo: 'Bloco AA', regra: 'regra inventada', gate: 'gate inventado' },
        { numero: 2, titulo: 'Bloco BB', regra: '', gate: '' },
      ])
    const gravadas = await linhas(`select bloco, ordem, tag, rede, orig, borne_orig, term_orig, dest, borne_dest,
      term_dest, cor, mm2::text, corte, obs_manual, perigo, alerta
      from public.conexoes_linhas where modelo_id = ${m.id} order by bloco, ordem`)
    const esperadas = exemplo().blocos.flatMap((b: any) =>
      b.linhas.map((l: any, i: number) => ({ bloco: b.numero, ordem: i + 1, ...l, mm2: String(l.mm2) })),
    )
    // mm2 volta como texto do numeric: 0.75 e 6
    expect(gravadas.map((g) => ({ ...g, mm2: String(Number(g.mm2)) }))).toEqual(esperadas)
  })

  it('aspas e barra chegam iguais', async () => {
    const [l] = await linhas(`select obs_manual from public.conexoes_linhas where tag = '#BB1'`)
    expect(l.obs_manual).toBe(exemplo().blocos[1].linhas[0].obs_manual)
    const [o] = await linhas(`select orig from public.conexoes_linhas where tag = '#BB2'`)
    expect(o.orig).toBe("D'AA")
  })

  it('uma obra nova recebe a cópia na mesma ordem', async () => {
    await banco.db.exec(`insert into public.conexoes_obras (nome) values ('obra inventada')`)
    const copia = await linhas(`select tag from public.conexoes_obra_linhas l
      join public.conexoes_obras o on o.id = l.obra_id where o.nome = 'obra inventada' order by l.id`)
    expect(copia.map((c) => c.tag)).toEqual(['#AA3', '#AA1', '#AA2', '#BB1', '#BB2'])
  })

  it('segunda execução é recusada e nada muda', async () => {
    const antes = await foto()
    await expect(aplicar(gerarSql(exemplo()))).rejects.toThrow(/já existe um modelo de conexões/)
    expect(await foto()).toEqual(antes)
  })

  it('outro nome com a mesma tag é outro modelo: carrega e passa a ser o vigente', async () => {
    await aplicar(gerarSql(exemplo('modelo BB')))
    expect(await linhas('select nome from public.conexoes_modelos where vigente')).toEqual([{ nome: 'modelo BB' }])
    expect((await linhas('select count(*)::int as n from public.conexoes_linhas'))[0].n).toBe(10)
  })
})

describe('carga do modelo de conexões: linha de comando', () => {
  const ferramenta = fileURLToPath(new URL('../tools/carga-conexoes.ts', import.meta.url))
  const rodar = (...args: string[]) => spawnSync(process.execPath, [ferramenta, ...args], { encoding: 'utf8' })

  it('grava o SQL, recusa entrada inválida e não sobrescreve arquivo alheio', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'carga-conexoes-'))
    const [entrada, saida, alheio] = ['entrada.json', 'saida.sql', 'alheio.sql'].map((n) => join(pasta, n))
    try {
      writeFileSync(entrada, '﻿' + JSON.stringify(exemplo()))
      expect(rodar(entrada, saida).status).toBe(0)
      expect(readFileSync(saida, 'utf8')).toBe(gerarSql(exemplo()))

      // saída anterior da própria ferramenta: some quando a entrada nova é inválida
      writeFileSync(entrada, JSON.stringify(com((e) => (e.blocos[0].linhas[0].mm2 = 0))))
      const r = rodar(entrada, saida)
      expect(r.status).toBe(1)
      expect(r.stderr.includes('mm2')).toBe(true)
      expect(existsSync(saida)).toBe(false)

      writeFileSync(entrada, JSON.stringify(exemplo()))
      writeFileSync(alheio, 'select 1;\n')
      expect(rodar(entrada, alheio).status).toBe(1)
      expect(readFileSync(alheio, 'utf8')).toBe('select 1;\n')

      expect(rodar(entrada, join(pasta, 'saida.txt')).status).toBe(1)
      expect(rodar(entrada, entrada).status).toBe(1)
      expect(rodar(entrada).status).toBe(1)
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
})
