// Ferramenta de carga do quadro. Componentes e ligações são inventados: a fiação real não entra no repositório.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { beforeAll, beforeEach, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'
import { gerarSql } from '../tools/carga-quadro.ts'

const TECNICO = '00000000-0000-0000-0000-000000000002'

const exemplo = (): any => ({
  componentes: [
    {
      codigo: 'AA', nome: 'Componente AA', tipo_desenho: 'contatos', niveis: [1, 3], apelidos: ['AX', 'AY'],
      bornes: [
        { marcacao: '1', par: 0, lado: 0 },
        { marcacao: '2', par: 0, lado: 1 },
        { marcacao: 'P 3', par: 1, lado: 0 },
      ],
    },
    {
      codigo: 'BB', nome: 'Componente BB', tipo_desenho: 'conector', niveis: [2],
      bornes: [{ marcacao: '1', par: 0, lado: 0 }, { marcacao: '2', par: 1, lado: 0 }],
    },
  ],
  ligacoes: [
    {
      a: 'AA 1', b: 'BB 1', tipo: 'fio', cor: 'azul', secao_mm2: 1.5, comprimento_cm: 40, numero_lista: 7,
      fonte: 'fonte inventada 1', nota: 'nota inventada',
    },
    { a: 'AA 2', b: 'BB 2', tipo: 'contato', fechado_em: ['viagem', 'parado'], situacao: 'em_conflito', fonte: 'fonte inventada 2' },
    { a: 'AA P 3', b: 'AA 1', tipo: 'jumper', situacao: 'a_conferir', fonte: 'fonte inventada 3' },
  ],
  textos: [{ alvo: 'AA', texto: 'Texto do componente' }, { alvo: 'AA P 3', texto: 'Texto do borne' }],
  referencias: [
    { nivel: 1, tipo: 'desenho', documento: 'Desenho inventado', pagina: '2', descricao: 'folha' },
    { nivel: 2, tipo: 'manual', documento: 'Manual inventado', pagina: '10-11' },
  ],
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

const TABELAS = ['componentes', 'bornes', 'ligacoes', 'ligacao_notas', 'ligacao_versoes', 'textos', 'referencias']
const contagens = async () => {
  const r: Record<string, number> = {}
  for (const t of TABELAS) r[t] = (await linhas(`select count(*)::int as n from public.quadro_${t}`))[0].n as number
  return r
}
const CARREGADO = {
  componentes: 2, bornes: 5, ligacoes: 3, ligacao_notas: 3, ligacao_versoes: 0, textos: 2, referencias: 2,
}

/** O exemplo com uma alteração. */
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
  expect(trechos.filter((t) => !mensagem.includes(t)).map((t) => `falta "${t}" em "${mensagem}"`)).toEqual([])
}

beforeAll(async () => {
  banco = await criarBanco()
  await banco.novo(TECNICO, 'tecnico@exemplo.test', { full_name: 'tecnico' })
  await banco.db.exec(`update public.profiles set status = 'aprovado', role = 'tecnico' where id = '${TECNICO}'`)
})

beforeEach(async () => {
  await banco.db.exec(`truncate ${TABELAS.map((t) => `public.quadro_${t}`).join(', ')} cascade`)
})

describe('carga do quadro', () => {
  it('carrega componentes, ligações, notas, textos e referências', async () => {
    await aplicar(gerarSql(exemplo()))
    expect(await contagens()).toEqual(CARREGADO)

    expect(await linhas('select codigo, nome, tipo_desenho, niveis, apelidos from public.quadro_componentes order by codigo'))
      .toEqual([
        { codigo: 'AA', nome: 'Componente AA', tipo_desenho: 'contatos', niveis: [1, 3], apelidos: ['AX', 'AY'] },
        { codigo: 'BB', nome: 'Componente BB', tipo_desenho: 'conector', niveis: [2], apelidos: [] },
      ])

    const nomeBorne = (id: string) =>
      `(select c.codigo || ' ' || b.marcacao from public.quadro_bornes b
        join public.quadro_componentes c on c.id = b.componente_id where b.id = ${id})`
    expect(
      await linhas(
        `select ${nomeBorne('l.borne_a')} as a, ${nomeBorne('l.borne_b')} as b, tipo, fechado_em, cor,
           secao_mm2::float8 as secao_mm2, comprimento_cm, numero_lista, situacao, fonte, nota
         from public.quadro_ligacoes l join public.quadro_ligacao_notas n on n.ligacao_id = l.id order by fonte`,
      ),
    ).toEqual([
      {
        a: 'AA 1', b: 'BB 1', tipo: 'fio', fechado_em: [], cor: 'azul', secao_mm2: 1.5, comprimento_cm: 40,
        numero_lista: 7, situacao: 'a_conferir', fonte: 'fonte inventada 1', nota: 'nota inventada',
      },
      {
        a: 'AA 2', b: 'BB 2', tipo: 'contato', fechado_em: ['viagem', 'parado'], cor: null, secao_mm2: null,
        comprimento_cm: null, numero_lista: null, situacao: 'em_conflito', fonte: 'fonte inventada 2', nota: '',
      },
      {
        a: 'AA P 3', b: 'AA 1', tipo: 'jumper', fechado_em: [], cor: null, secao_mm2: null, comprimento_cm: null,
        numero_lista: null, situacao: 'a_conferir', fonte: 'fonte inventada 3', nota: '',
      },
    ])

    expect(
      await linhas(
        `select coalesce((select codigo from public.quadro_componentes where id = t.componente_id),
           ${nomeBorne('t.borne_id')}) as alvo, texto from public.quadro_textos t order by alvo`,
      ),
    ).toEqual([{ alvo: 'AA', texto: 'Texto do componente' }, { alvo: 'AA P 3', texto: 'Texto do borne' }])

    expect(await linhas('select nivel, tipo, documento, pagina, descricao from public.quadro_referencias order by nivel'))
      .toEqual([
        { nivel: 1, tipo: 'desenho', documento: 'Desenho inventado', pagina: '2', descricao: 'folha' },
        { nivel: 2, tipo: 'manual', documento: 'Manual inventado', pagina: '10-11', descricao: '' },
      ])
  })

  it('nada entra confirmado, e o técnico não vê ligação alguma', async () => {
    const sql = gerarSql(exemplo())
    expect(sql.includes(`'confirmada'`)).toBe(false)
    await aplicar(sql)
    for (const tabela of ['quadro_ligacoes', 'quadro_textos']) {
      expect(
        await linhas(
          `select * from public.${tabela} where situacao not in ('a_conferir', 'em_conflito')
             or confirmada_por is not null or confirmada_por_nome is not null or confirmada_em is not null`,
        ),
      ).toEqual([])
      expect((await banco.como(TECNICO, `select * from public.${tabela}`)).rows).toEqual([])
    }
    expect((await banco.como(TECNICO, 'select * from public.quadro_ligacao_notas')).rows).toEqual([])
    // o técnico vê o componente: o vazio acima vem da situação, não do perfil
    expect((await banco.como(TECNICO, 'select * from public.quadro_componentes')).rows).toHaveLength(2)
  })

  it.each(['confirmada', 'arquivada', 'Confirmada', ''])('pedir "%s" é recusado', async (situacao) => {
    recusa((e) => (e.ligacoes[0].situacao = situacao), 'ligacoes[0]', `"${situacao}"`)
  })

  it('pedir confirmação por qualquer campo é recusado', async () => {
    recusa((e) => (e.ligacoes[0].situacao = 'confirmada'), 'confirmada')
    recusa((e) => (e.ligacoes[0].confirmada_por = TECNICO), 'ligacoes[0]', 'confirmada_por')
    recusa((e) => (e.ligacoes[0].confirmada_em = '2026-01-01'), 'ligacoes[0]', 'confirmada_em')
    recusa((e) => (e.ligacoes[0].versao = 1), 'ligacoes[0]', 'versao')
    recusa((e) => (e.textos[0].situacao = 'confirmada'), 'textos[0]', 'situacao')
  })

  it('borne inexistente, repetido ou sem fonte é recusado', async () => {
    recusa((e) => (e.ligacoes[1].b = 'BB 9'), 'ligacoes[1]', '"BB 9"')
    recusa((e) => (e.ligacoes[1].a = 'ZZ 1'), 'ligacoes[1]', '"ZZ 1"')
    recusa((e) => (e.ligacoes[1].a = 'AA'), 'ligacoes[1]', '"AA"')
    // apelido serve para a busca; a referência usa o código
    recusa((e) => (e.ligacoes[1].a = 'AX 2'), 'ligacoes[1]', '"AX 2"')
    recusa((e) => (e.textos[1].alvo = 'AA 99'), 'textos[1]', '"AA 99"')
    recusa((e) => (e.textos[0].alvo = 'ZZ'), 'textos[0]', '"ZZ"')
    recusa((e) => e.componentes[1].bornes.push({ marcacao: '1', par: 5, lado: 0 }), 'componentes[1]', '"BB 1"', 'repetido')
    recusa((e) => e.componentes[1].bornes.push({ marcacao: '3', par: 0, lado: 0 }), 'componentes[1]', '"BB 3"', 'posição')
    recusa((e) => (e.componentes[1].codigo = 'AA'), 'componentes[1]', '"AA"', 'repetido')
    recusa((e) => e.textos.push({ alvo: 'AA', texto: 'outro' }), 'textos[2]', '"AA"', 'repetido')
    recusa((e) => (e.ligacoes[0].b = 'AA 1'), 'ligacoes[0]', '"AA 1"')
    for (const fonte of [undefined, '', '   ', 5]) {
      recusa((e) => (e.ligacoes[2].fonte = fonte), 'ligacoes[2]', 'AA P 3', 'fonte')
    }
  })

  it.each(['A A', ' AA', 'AA ', 'A\tA', 'A A', ''])('código ou apelido que não é uma palavra é recusado (%s)', async (nome) => {
    recusa((e) => (e.componentes[1].codigo = nome), 'componentes[1]', 'codigo')
    recusa((e) => (e.componentes[0].apelidos = ['AX', nome]), 'componentes[0]', 'apelidos')
  })

  it('campo com nome errado ou valor fora das regras é recusado citando o item', async () => {
    // um nome de campo errado não pode ser ignorado: "situação" faria um conflito entrar como a_conferir
    recusa((e) => (e.ligacoes[0]['situação'] = 'em_conflito'), 'ligacoes[0]', 'situação')
    recusa((e) => (e['ligações'] = []), 'ligações')
    recusa((e) => delete e.ligacoes, 'ligacoes')
    // sem componente, repetir a carga duplicaria as referências
    recusa((e) => Object.assign(e, { componentes: [], ligacoes: [], textos: [] }), 'componentes')
    recusa((e) => (e.ligacoes[0].tipo = 'solda'), 'ligacoes[0]', 'tipo')
    recusa((e) => (e.ligacoes[0].fechado_em = ['viagem']), 'ligacoes[0]', 'fechado_em')
    recusa((e) => delete e.ligacoes[1].fechado_em, 'ligacoes[1]', 'fechado_em')
    recusa((e) => (e.ligacoes[1].fechado_em = ['outro']), 'ligacoes[1]', 'fechado_em')
    recusa((e) => (e.ligacoes[0].comprimento_cm = 1.5), 'ligacoes[0]', 'comprimento_cm')
    recusa((e) => (e.ligacoes[0].numero_lista = '7'), 'ligacoes[0]', 'numero_lista')
    recusa((e) => (e.ligacoes[0].secao_mm2 = '1,5'), 'ligacoes[0]', 'secao_mm2')
    recusa((e) => (e.ligacoes[0].cor = 3), 'ligacoes[0]', 'cor')
    recusa((e) => (e.ligacoes[0].nota = 'a\u0000b'), 'ligacoes[0]', 'nota')
    recusa((e) => (e.componentes[0].tipo_desenho = 'outro'), 'componentes[0]', 'tipo_desenho')
    recusa((e) => (e.componentes[0].niveis = [16]), 'componentes[0]', 'niveis')
    recusa((e) => (e.componentes[0].nome = ''), 'componentes[0]', 'nome')
    recusa((e) => (e.componentes[0].bornes[0].marcacao = ' 1'), 'componentes[0]', 'marcacao')
    recusa((e) => (e.componentes[0].bornes[0].lado = 2), 'componentes[0]', 'lado')
    recusa((e) => (e.componentes[0].bornes[0].par = '0'), 'componentes[0]', 'par')
    recusa((e) => (e.referencias[0].nivel = 0), 'referencias[0]', 'nivel')
    recusa((e) => (e.referencias[0].tipo = 'foto'), 'referencias[0]', 'tipo')
    recusa((e) => (e.referencias[0].pagina = 2), 'referencias[0]', 'pagina')
    recusa((e) => (e.textos[0].texto = ' '), 'textos[0]', 'texto')
    recusa((e) => (e.ligacoes[0] = null), 'ligacoes[0]')
    for (const entrada of [null, [], 'x']) {
      let lancou = false
      try { gerarSql(entrada) } catch { lancou = true }
      expect(lancou).toBe(true)
    }
  })

  it('aspas no texto não quebram o SQL', async () => {
    const veneno = `d'água ''dupla'' "x" \\ $$ ); update public.quadro_ligacoes set situacao = 'confirmada'; -- \n fim\\'`
    const palavra = `A'A";--`
    await aplicar(
      gerarSql(
        com((e) => {
          e.componentes[0].codigo = palavra
          e.componentes[0].nome = veneno
          e.componentes[0].apelidos = [`x',"y}`]
          e.componentes[0].bornes[0].marcacao = veneno.replace('\n', '')
          e.ligacoes = [{ a: `${palavra} ${veneno.replace('\n', '')}`, b: 'BB 1', tipo: 'fio', cor: veneno, fonte: veneno, nota: veneno }]
          e.textos = [{ alvo: palavra, texto: veneno }]
          e.referencias = [{ nivel: 1, tipo: 'manual', documento: veneno, pagina: veneno, descricao: veneno }]
        }),
      ),
    )
    expect(await linhas('select nome, apelidos from public.quadro_componentes where codigo <> $$BB$$'))
      .toEqual([{ nome: veneno, apelidos: [`x',"y}`] }])
    expect(await linhas('select cor, situacao, fonte, nota from public.quadro_ligacoes l join public.quadro_ligacao_notas n on n.ligacao_id = l.id'))
      .toEqual([{ cor: veneno, situacao: 'a_conferir', fonte: veneno, nota: veneno }])
    expect(await linhas('select texto from public.quadro_textos')).toEqual([{ texto: veneno }])
    expect(await linhas('select documento, pagina, descricao from public.quadro_referencias'))
      .toEqual([{ documento: veneno, pagina: veneno, descricao: veneno }])
  })

  it('repetir a carga é recusado e não duplica', async () => {
    const sql = gerarSql(exemplo())
    await aplicar(sql)
    await expect(aplicar(sql)).rejects.toThrow(/duplicate key/)
    expect(await contagens()).toEqual(CARREGADO)
  })

  // O PGlite já trata o script como um bloco só; outros clientes aplicam comando a comando sem begin/commit.
  it('o SQL é uma transação explícita', () => {
    const sql = gerarSql(exemplo())
    expect(sql.startsWith('begin;\n')).toBe(true)
    expect(sql.endsWith('\ncommit;\n')).toBe(true)
  })

  it('um só código que já exista derruba a carga inteira', async () => {
    await banco.db.exec(
      `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis) values ('BB', 'Já havia', 'carga', '{1}')`,
    )
    await expect(aplicar(gerarSql(exemplo()))).rejects.toThrow(/duplicate key/)
    expect(await contagens()).toEqual({
      componentes: 1, bornes: 0, ligacoes: 0, ligacao_notas: 0, ligacao_versoes: 0, textos: 0, referencias: 0,
    })
  })

  it('pela linha de comando grava o SQL, e entrada recusada não grava nada', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'carga-'))
    const ferramenta = fileURLToPath(new URL('../tools/carga-quadro.ts', import.meta.url))
    const [entrada, saida, naoSai] = ['entrada.json', 'saida.sql', 'nao.sql'].map((n) => join(pasta, n))
    try {
      // com BOM, como editores do Windows costumam gravar
      writeFileSync(entrada, '﻿' + JSON.stringify(exemplo()))
      execFileSync(process.execPath, [ferramenta, entrada, saida])
      expect(readFileSync(saida, 'utf8')).toBe(gerarSql(exemplo()))

      writeFileSync(entrada, JSON.stringify(com((e) => (e.ligacoes[0].situacao = 'confirmada'))))
      const r = spawnSync(process.execPath, [ferramenta, entrada, naoSai], { encoding: 'utf8' })
      expect(r.status).toBe(1)
      expect(r.stderr.includes('confirmada')).toBe(true)
      expect(existsSync(naoSai)).toBe(false)

      expect(spawnSync(process.execPath, [ferramenta, entrada]).status).toBe(1)
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })

  describe('linha de comando: o que não pode sobrar nem estragar', () => {
    const ferramenta = fileURLToPath(new URL('../tools/carga-quadro.ts', import.meta.url))
    const rodar = (...args: string[]) => spawnSync(process.execPath, [ferramenta, ...args], { encoding: 'utf8' })
    let pasta = ''
    let entrada = ''
    let saida = ''
    beforeEach(() => {
      pasta = mkdtempSync(join(tmpdir(), 'carga-'))
      ;[entrada, saida] = ['entrada.json', 'saida.sql'].map((n) => join(pasta, n))
    })
    const limpar = () => rmSync(pasta, { recursive: true, force: true })

    it('entrada que não é UTF-8 é recusada, em vez de virar texto trocado', () => {
      try {
        // "ç" em Latin-1 (0xE7) não é UTF-8 válido; sem fatal viraria "�" calado no SQL
        const json = JSON.stringify(com((e) => (e.componentes[0].nome = 'Chave X')))
        writeFileSync(entrada, Buffer.from(json.replace('Chave X', 'Chave ç'), 'latin1'))
        const r = rodar(entrada, saida)
        expect(r.status).toBe(1)
        expect(r.stderr.includes('UTF-8')).toBe(true)
        expect(existsSync(saida)).toBe(false)

        // UTF-8 de verdade, com BOM, continua aceito
        writeFileSync(entrada, '﻿' + json.replace('Chave X', 'Chave ç'))
        expect(rodar(entrada, saida).status).toBe(0)
        expect(readFileSync(saida, 'utf8').includes(`'Chave ç'`)).toBe(true)
      } finally {
        limpar()
      }
    })

    it('entrada e saída no mesmo arquivo são recusadas e a entrada fica intacta', () => {
      try {
        const json = JSON.stringify(exemplo())
        writeFileSync(entrada, json)
        const outraGrafia = join(pasta, '.', 'ENTRADA.json')
        for (const alvo of [entrada, join(pasta, 'x', '..', 'entrada.json'), ...(process.platform === 'win32' ? [outraGrafia] : [])]) {
          const r = rodar(entrada, alvo)
          expect(r.status).toBe(1)
          expect(r.stderr.includes('mesmo arquivo')).toBe(true)
          expect(readFileSync(entrada, 'utf8')).toBe(json)
        }
      } finally {
        limpar()
      }
    })

    it('execução que falha não deixa o SQL antigo no lugar da saída', () => {
      try {
        writeFileSync(entrada, JSON.stringify(exemplo()))
        expect(rodar(entrada, saida).status).toBe(0)
        expect(existsSync(saida)).toBe(true)

        writeFileSync(entrada, JSON.stringify(com((e) => (e.ligacoes[0].tipo = 'solda'))))
        expect(rodar(entrada, saida).status).toBe(1)
        expect(existsSync(saida)).toBe(false)

        expect(rodar(entrada, saida).status).toBe(1)
        expect(existsSync(saida)).toBe(false)

        // JSON quebrado também
        writeFileSync(saida, gerarSql(exemplo()))
        writeFileSync(entrada, '{')
        expect(rodar(entrada, saida).status).toBe(1)
        expect(existsSync(saida)).toBe(false)
      } finally {
        limpar()
      }
    })

    it('argumentos trocados não apagam nem alteram nenhum dos dois arquivos', () => {
      try {
        writeFileSync(entrada, JSON.stringify(exemplo()))
        writeFileSync(saida, gerarSql(exemplo()))
        const antes = [readFileSync(entrada), readFileSync(saida)]
        const r = rodar(saida, entrada)
        expect(r.status).toBe(1)
        expect(r.stderr.includes('.sql')).toBe(true)
        expect([readFileSync(entrada), readFileSync(saida)]).toEqual(antes)
      } finally {
        limpar()
      }
    })

    it('saída sem .sql é recusada antes de ler ou gravar qualquer coisa', () => {
      try {
        const outra = join(pasta, 'notas.txt')
        // a entrada não existe: a recusa vem antes da leitura
        const semEntrada = rodar(entrada, outra)
        expect(semEntrada.status).toBe(1)
        expect(semEntrada.stderr.includes('.sql')).toBe(true)
        expect(existsSync(outra)).toBe(false)

        // nem um SQL desta ferramenta é tocado quando o nome não termina em .sql
        for (const conteudo of ['anotações', gerarSql(exemplo())]) {
          writeFileSync(outra, conteudo)
          for (const json of ['{', JSON.stringify(exemplo())]) {
            writeFileSync(entrada, json)
            expect(rodar(entrada, outra).status).toBe(1)
            expect(readFileSync(outra, 'utf8')).toBe(conteudo)
          }
        }
      } finally {
        limpar()
      }
    })

    it('arquivo .sql que não é saída desta ferramenta fica intacto, falhe ou não a carga', () => {
      try {
        for (const conteudo of ['', 'select 1;\n', 'begin;\ndelete from x;\ncommit;\n', '-- meu\n' + gerarSql(exemplo())]) {
          writeFileSync(saida, conteudo)
          for (const json of ['{', JSON.stringify(exemplo())]) {
            writeFileSync(entrada, json)
            const r = rodar(entrada, saida)
            expect(r.status).toBe(1)
            expect(r.stderr.includes('não é uma saída desta ferramenta')).toBe(true)
            expect(readFileSync(saida, 'utf8')).toBe(conteudo)
          }
        }
      } finally {
        limpar()
      }
    })

    it('SQL antigo da ferramenta é sobrescrito no sucesso e apagado na falha', () => {
      try {
        const antigo = gerarSql(com((e) => (e.componentes[0].nome = 'Nome antigo')))
        writeFileSync(saida, antigo)
        writeFileSync(entrada, JSON.stringify(exemplo()))
        expect(rodar(entrada, saida).status).toBe(0)
        expect(readFileSync(saida, 'utf8')).toBe(gerarSql(exemplo()))

        writeFileSync(saida, antigo)
        writeFileSync(entrada, '{')
        expect(rodar(entrada, saida).status).toBe(1)
        expect(existsSync(saida)).toBe(false)
      } finally {
        limpar()
      }
    })
  })

  it('número na lista segue o editor: inteiro maior que zero', async () => {
    recusa((e) => (e.ligacoes[0].numero_lista = 0), 'ligacoes[0]', 'numero_lista')
    recusa((e) => (e.ligacoes[0].numero_lista = -1), 'ligacoes[0]', 'numero_lista')
    expect(gerarSql(com((e) => (e.ligacoes[0].numero_lista = 1)))).toBeTruthy()
  })

  it('cor é gravada sem espaços nas pontas, como no editor', async () => {
    await aplicar(gerarSql(com((e) => (e.ligacoes[0].cor = '  verde/amarelo \t'))))
    expect(await linhas('select cor from public.quadro_ligacoes where cor is not null')).toEqual([{ cor: 'verde/amarelo' }])
    recusa((e) => (e.ligacoes[0].cor = '   '), 'ligacoes[0]', 'cor')
  })
})

describe('acrescentar bornes a componente que já está no banco', () => {
  const segunda = (): any => ({
    componentes: [
      { codigo: 'CC', nome: 'Componente CC', tipo_desenho: 'conector', niveis: [4], bornes: [{ marcacao: '1', par: 0, lado: 0, rotulo: 'K1' }] },
      { codigo: 'AA', existente: true, bornes: [{ marcacao: 'A9', par: 90, lado: 0 }] },
    ],
    ligacoes: [{ a: 'CC 1', b: 'AA A9', tipo: 'fio', fonte: 'inventada' }],
    textos: [],
    referencias: [],
  })

  it('liga o componente novo ao borne novo do que já existe, com o rótulo', async () => {
    await aplicar(gerarSql(exemplo()))
    await aplicar(gerarSql(segunda()))
    expect(await linhas(`select c.codigo, b.marcacao, b.rotulo from public.quadro_bornes b
      join public.quadro_componentes c on c.id = b.componente_id where b.marcacao in ('1', 'A9') and c.codigo in ('AA', 'CC')
      and (c.codigo = 'CC' or b.marcacao = 'A9') order by 1`))
      .toEqual([{ codigo: 'AA', marcacao: 'A9', rotulo: '' }, { codigo: 'CC', marcacao: '1', rotulo: 'K1' }])
    expect((await linhas('select 1 as x from public.quadro_componentes')).length).toBe(3)
  })

  it('componente que não está no banco derruba a carga inteira', async () => {
    await expect(aplicar(gerarSql(segunda()))).rejects.toThrow(/componente_id/)
    await banco.db.exec('rollback')
    expect((await linhas('select 1 as x from public.quadro_componentes')).length).toBe(0)
  })

  it('só com componentes existentes é recusada: nada impediria repetir', () => {
    const e = segunda()
    e.componentes = [e.componentes[1]]
    e.ligacoes = []
    assert.throws(() => gerarSql(e), /componente novo/)
  })

  it('existente não aceita nome nem lista de bornes vazia', () => {
    const comNome = segunda()
    comNome.componentes[1].nome = 'x'
    assert.throws(() => gerarSql(comNome), /campo não aceito/)
    const vazio = segunda()
    vazio.componentes[1].bornes = []
    vazio.ligacoes = []
    assert.throws(() => gerarSql(vazio), /ao menos um borne/)
  })
})
