// Conexões por obra: quem lê e grava, cópia por obra, histórico e aplicação de mudança. Dados inventados (o repositório é público).
import { beforeAll, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const TECNICO = '00000000-0000-0000-0000-000000000002'
const PRODUCAO = '00000000-0000-0000-0000-000000000003'
const CLIENTE = '00000000-0000-0000-0000-000000000001'
const PENDENTE = '00000000-0000-0000-0000-000000000004'
const TABELAS = ['modelos', 'blocos', 'linhas', 'obras', 'obra_linhas', 'historico'].map((t) => `public.conexoes_${t}`)
let banco: Banco
let modelo = 0

type L = Record<string, any>
const linhas = async (uid: string | null, sql: string) => (await banco.como<L>(uid, sql)).rows
/** Como o dono do banco (editor SQL). */
const dono = async (sql: string, params: unknown[] = []) => (await banco.db.query<L>(sql, params)).rows
const texto = (v: string) => `'${v.replace(/'/g, "''")}'`

let numero = 0
const novaObra = async (uid = TECNICO): Promise<number> =>
  (await linhas(uid, `insert into public.conexoes_obras (nome) values ('Obra Teste ${++numero}') returning id`))[0].id
const linha = async (obra: number, tag: string) =>
  (await dono('select * from public.conexoes_obra_linhas where obra_id = $1 and tag = $2', [obra, tag]))[0]
/** Tudo da obra: serve para conferir que nada mudou. */
const retrato = async (obra: number) => [
  await dono('select * from public.conexoes_obra_linhas where obra_id = $1 order by id', [obra]),
  await dono('select * from public.conexoes_historico where obra_id = $1 order by id', [obra]),
]
const doModelo = () => dono('select * from public.conexoes_linhas order by id')
const historico = (id: number) =>
  linhas(ADMIN, `select quem, quem_nome, origem, antes, depois, motivo from public.conexoes_historico
    where linha_id = ${id} order by id`)
const gravar = (uid: string, id: number, set: string) =>
  linhas(uid, `update public.conexoes_obra_linhas set ${set} where id = ${id} returning montado, obs, versao`)
const encerrar = (uid: string, obra: number, valor: boolean) =>
  linhas(uid, `update public.conexoes_obras set encerrada = ${valor} where id = ${obra} returning encerrada`)
const aplicar = async (obra: number, mudancas: unknown, por = 'Aprovador Teste'): Promise<number> =>
  (await dono('select private.conexoes_aplicar($1, $2::jsonb, $3) as n', [obra, JSON.stringify(mudancas), por]))[0].n
const CAMPOS = {
  rede: 'R9', orig: 'AA', borne_orig: '9', term_orig: 'T1', dest: 'BB', borne_dest: '9', term_dest: 'T2',
  cor: 'verde', mm2: 0.75, corte: '10',
}
const alterar = (tag: string, antes: object, depois: object, motivo = 'motivo inventado') =>
  ({ tag, tipo: 'alterar', antes, depois, motivo })
const incluir = (tag: string, depois: object = { bloco: 1, ...CAMPOS }) =>
  ({ tag, tipo: 'incluir', antes: {}, depois, motivo: 'fio novo' })
const retirar = (tag: string, antes: object = {}) => ({ tag, tipo: 'retirar', antes, depois: {}, motivo: 'fio retirado' })
/** Os dez campos de ligação como estão agora: o que a pessoa viu ao ler a linha. */
const lidos = async (obra: number, tag: string) => {
  const l = await linha(obra, tag)
  return { ...Object.fromEntries(Object.keys(CAMPOS).map((c) => [c, l[c]])), mm2: Number(l.mm2) }
}
const retirarLido = async (obra: number, tag: string) => retirar(tag, await lidos(obra, tag))

async function criarModelo(nome: string, cor: string) {
  const id = (await dono(`insert into public.conexoes_modelos (nome, titulo, subtitulo, rodape, vigente)
    values ($1, 'Título', 'Subtítulo', 'Rodapé', true) returning id`, [nome]))[0].id
  await dono(`insert into public.conexoes_blocos (modelo_id, numero, titulo, regra, gate)
    values (${id}, 1, 'Bloco 1', 'regra', 'gate'), (${id}, 2, 'Bloco 2', '', '')`)
  for (const [bloco, ordem, tag] of [[1, 1, '#001'], [1, 2, '#002'], [2, 1, '#003']]) {
    await dono(`insert into public.conexoes_linhas (modelo_id, bloco, ordem, tag, rede, orig, borne_orig, term_orig,
      dest, borne_dest, term_dest, cor, mm2, corte, obs_manual, perigo, alerta)
      values (${id}, ${bloco}, ${ordem}, '${tag}', 'R1', 'AA', '1', 'T1', 'BB', '${ordem}', 'T2',
      '${cor}', 1.5, '84→95', 'nota', ${ordem === 2}, ${bloco === 2})`)
  }
  return id as number
}

beforeAll(async () => {
  banco = await criarBanco()
  for (const [id, role] of [[ADMIN, 'admin'], [TECNICO, 'tecnico'], [PRODUCAO, 'producao'], [CLIENTE, 'cliente']]) {
    await banco.novo(id, `${role}@exemplo.test`, { full_name: `Pessoa ${role}` })
    await banco.db.exec(`update public.profiles set status = 'aprovado', role = '${role}' where id = '${id}'`)
  }
  await banco.novo(PENDENTE, 'pendente@exemplo.test', { full_name: 'Pessoa pendente' })
  modelo = await criarModelo('Modelo Teste', 'azul')
})

describe('conexões: quem pode', () => {
  it('cliente, pendente e visitante não leem nem gravam nada', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    await gravar(TECNICO, alvo.id, `obs = 'x'`)
    const antes = await retrato(obra)
    for (const uid of [CLIENTE, PENDENTE]) {
      for (const t of TABELAS) expect(await linhas(uid, `select * from ${t}`)).toEqual([])
      await expect(novaObra(uid)).rejects.toThrow(/row-level security/)
      expect(await gravar(uid, alvo.id, 'montado = true')).toEqual([])
      expect(await encerrar(uid, obra, true)).toEqual([])
    }
    for (const t of TABELAS) {
      await expect(linhas(null, `select * from ${t}`)).rejects.toThrow(/permission denied/)
    }
    await expect(linhas(null, `insert into public.conexoes_obras (nome) values ('Obra Teste anon')`))
      .rejects.toThrow(/permission denied/)
    await expect(linhas(null, 'update public.conexoes_obra_linhas set montado = true')).rejects.toThrow(/permission denied/)
    await expect(linhas(null, 'update public.conexoes_obras set encerrada = true')).rejects.toThrow(/permission denied/)
    expect(await retrato(obra)).toEqual(antes)
    expect((await dono('select encerrada from public.conexoes_obras where id = $1', [obra]))[0].encerrada).toBe(false)
  })

  it('técnico lê, cria obra, marca, escreve e encerra; não lê o histórico', async () => {
    for (const uid of [TECNICO, PRODUCAO, ADMIN]) {
      const obra = await novaObra(uid)
      const alvo = await linha(obra, '#001')
      for (const t of TABELAS.slice(0, -1)) expect((await linhas(uid, `select * from ${t}`)).length > 0).toBe(true)
      expect(await gravar(uid, alvo.id, 'montado = true')).toEqual([{ montado: true, obs: '', versao: 2 }])
      expect(await gravar(uid, alvo.id, `obs = 'ok'`)).toEqual([{ montado: true, obs: 'ok', versao: 3 }])
      expect(await encerrar(uid, obra, true)).toEqual([{ encerrada: true }])
    }
    expect(await linhas(TECNICO, 'select * from public.conexoes_historico')).toEqual([])
    expect(await linhas(PRODUCAO, 'select * from public.conexoes_historico')).toEqual([])
    expect((await linhas(ADMIN, 'select * from public.conexoes_historico')).length > 0).toBe(true)
  })

  it('o site não altera dado de ligação, nem histórico, nem modelo', async () => {
    await novaObra()
    const comandos = [
      ...['bloco = 2', 'ordem = 9', `tag = 'z'`, `rede = 'z'`, `orig = 'z'`, `borne_orig = 'z'`, `term_orig = 'z'`,
        `dest = 'z'`, `borne_dest = 'z'`, `term_dest = 'z'`, `cor = 'z'`, 'mm2 = 9', `corte = 'z'`, `obs_manual = 'z'`,
        'perigo = true', 'alerta = true', 'alterada = true', `antes = '{}'`, 'retirada = true', 'versao = 1',
        'obra_id = 1'].map((s) => `update public.conexoes_obra_linhas set ${s}`),
      `insert into public.conexoes_obra_linhas (obra_id) values (1)`,
      'delete from public.conexoes_obra_linhas',
      `update public.conexoes_obras set nome = 'z'`,
      `update public.conexoes_obras set modelo_id = 1`,
      `insert into public.conexoes_obras (nome, encerrada) values ('Obra Teste z', true)`,
      `insert into public.conexoes_obras (nome, criada_por_nome) values ('Obra Teste z', 'outro')`,
      'delete from public.conexoes_obras',
      `insert into public.conexoes_historico (origem) values ('tela')`,
      `update public.conexoes_historico set motivo = 'z'`,
      'delete from public.conexoes_historico',
      ...[['modelos', 'titulo'], ['blocos', 'regra'], ['linhas', 'cor']].flatMap(([t, coluna]) => [
        `insert into public.conexoes_${t} default values`,
        `update public.conexoes_${t} set ${coluna} = 'z'`,
        `delete from public.conexoes_${t}`,
      ]),
      ...TABELAS.map((t) => `truncate ${t}`),
    ]
    for (const uid of [TECNICO, ADMIN]) {
      for (const sql of comandos) await expect(linhas(uid, sql)).rejects.toThrow(/permission denied/)
    }
  })

  it('o site não chama conexoes_aplicar', async () => {
    const obra = await novaObra()
    const antes = await retrato(obra)
    const chamada = `select private.conexoes_aplicar(${obra}, ${texto(JSON.stringify([retirar('#001')]))}::jsonb, 'x')`
    for (const uid of [TECNICO, PRODUCAO, ADMIN, CLIENTE, null]) {
      await expect(linhas(uid, chamada)).rejects.toThrow(/permission denied/)
    }
    expect(await dono(`select r, has_function_privilege(r, 'private.conexoes_aplicar(bigint, jsonb, text)', 'execute') as pode
      from unnest(array['anon', 'authenticated']) r order by r`))
      .toEqual([{ r: 'anon', pode: false }, { r: 'authenticated', pode: false }])
    expect(await retrato(obra)).toEqual(antes)
  })

  it('marcar a mão uma origem de IA não muda a origem do histórico', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    await banco.db.exec(`set conexoes.aplicando = 'sim'; set conexoes.aprovado_por = 'falso'; set conexoes.motivo = 'falso'`)
    try {
      await gravar(TECNICO, alvo.id, 'montado = true')
    } finally {
      await banco.db.exec('reset conexoes.aplicando; reset conexoes.aprovado_por; reset conexoes.motivo')
    }
    expect(await historico(alvo.id)).toMatchObject([{ origem: 'tela', quem_nome: 'Pessoa tecnico', motivo: '' }])
  })
})

describe('conexões: obras', () => {
  it('criar obra copia todas as linhas do modelo vigente', async () => {
    const obra = await novaObra()
    const colunas = `bloco, ordem, tag, rede, orig, borne_orig, term_orig, dest, borne_dest, term_dest, cor, mm2, corte,
      obs_manual, perigo, alerta`
    expect(await linhas(TECNICO, `select ${colunas} from public.conexoes_obra_linhas where obra_id = ${obra} order by tag`))
      .toEqual(await dono(`select ${colunas} from public.conexoes_linhas where modelo_id = ${modelo} order by tag`))
    expect(await dono(`select distinct montado, obs, alterada, antes, retirada, versao
      from public.conexoes_obra_linhas where obra_id = $1`, [obra]))
      .toEqual([{ montado: false, obs: '', alterada: false, antes: null, retirada: false, versao: 1 }])
    expect(await dono(`select modelo_id, descricao, encerrada, criada_por, criada_por_nome, criada_em is not null as data
      from public.conexoes_obras where id = $1`, [obra])).toEqual([{
      modelo_id: modelo, descricao: '', encerrada: false, criada_por: TECNICO, criada_por_nome: 'Pessoa tecnico', data: true,
    }])
    expect(await dono('select * from public.conexoes_historico where obra_id = $1', [obra])).toEqual([])
  })

  it('sem modelo vigente é recusado', async () => {
    await dono('update public.conexoes_modelos set vigente = false')
    try {
      await expect(novaObra()).rejects.toThrow(/não há modelo de conexões carregado/)
    } finally {
      await dono('update public.conexoes_modelos set vigente = true where id = $1', [modelo])
    }
  })

  it('nome repetido com outra caixa ou espaços é recusado', async () => {
    const criar = (nome: string) => linhas(TECNICO, `insert into public.conexoes_obras (nome) values (${texto(nome)})`)
    await criar('Obra Teste Nome')
    await expect(criar('  obra teste NOME ')).rejects.toThrow(/duplicate key/)
    await expect(criar('\tObra Teste Nome\n')).rejects.toThrow(/duplicate key/)
    await expect(criar('   ')).rejects.toThrow(/check constraint/)
    await expect(criar('')).rejects.toThrow(/check constraint/)
  })

  it('marcar numa obra não muda outra obra nem o modelo', async () => {
    const [a, b] = [await novaObra(), await novaObra()]
    const outra = await retrato(b)
    const base = await doModelo()
    await gravar(TECNICO, (await linha(a, '#001')).id, `montado = true, obs = 'só na primeira'`)
    await aplicar(a, [alterar('#002', { cor: 'azul' }, { cor: 'preto' }), incluir('#090'), await retirarLido(a, '#003')])
    expect(await retrato(b)).toEqual(outra)
    expect(await doModelo()).toEqual(base)
  })

  it('modelo novo não muda obra existente', async () => {
    const antiga = await novaObra()
    const antes = await retrato(antiga)
    await expect(criarModelo('Modelo Teste 2', 'rosa')).rejects.toThrow(/duplicate key/) // só um vigente
    await dono('update public.conexoes_modelos set vigente = false')
    const novo = await criarModelo('Modelo Teste 3', 'rosa')
    try {
      expect(await retrato(antiga)).toEqual(antes)
      expect((await linha(await novaObra(), '#001')).cor).toBe('rosa')
    } finally {
      await dono('update public.conexoes_modelos set vigente = false')
      await dono('update public.conexoes_modelos set vigente = true where id = $1', [modelo])
    }
    expect(novo === modelo).toBe(false)
  })
})

describe('conexões: marcação e histórico', () => {
  it('marcar, desmarcar e observar geram histórico com quem, antes e depois', async () => {
    const alvo = await linha(await novaObra(), '#001')
    await gravar(TECNICO, alvo.id, 'montado = true')
    await gravar(PRODUCAO, alvo.id, 'montado = false')
    await gravar(ADMIN, alvo.id, `obs = 'conferir'`)
    const tela = (quem: string, papel: string, antes: object, depois: object) =>
      ({ quem, quem_nome: `Pessoa ${papel}`, origem: 'tela', antes, depois, motivo: '' })
    expect(await historico(alvo.id)).toEqual([
      tela(TECNICO, 'tecnico', { montado: false }, { montado: true }),
      tela(PRODUCAO, 'producao', { montado: true }, { montado: false }),
      tela(ADMIN, 'admin', { obs: '' }, { obs: 'conferir' }),
    ])
    expect(await dono('select bool_and(quando is not null and obra_id = $2) as ok from public.conexoes_historico where linha_id = $1',
      [alvo.id, alvo.obra_id])).toEqual([{ ok: true }])
  })

  it('update sem mudança não gera histórico nem sobe a versão', async () => {
    const alvo = await linha(await novaObra(), '#001')
    expect(await gravar(TECNICO, alvo.id, `montado = false, obs = ''`)).toEqual([{ montado: false, obs: '', versao: 1 }])
    expect(await historico(alvo.id)).toEqual([])
  })

  it('update com versão antiga não grava', async () => {
    const alvo = await linha(await novaObra(), '#001')
    await gravar(TECNICO, alvo.id, `obs = 'primeiro'`)
    expect(await linhas(PRODUCAO, `update public.conexoes_obra_linhas set obs = 'segundo'
      where id = ${alvo.id} and versao = 1 returning id`)).toEqual([])
    expect((await linha(alvo.obra_id, '#001')).obs).toBe('primeiro')
    expect(await historico(alvo.id)).toHaveLength(1)
  })

  it('histórico não se apaga nem se edita, nem pelo dono', async () => {
    const alvo = await linha(await novaObra(), '#001')
    await gravar(TECNICO, alvo.id, 'montado = true')
    const antes = await historico(alvo.id)
    for (const sql of [
      `update public.conexoes_historico set motivo = 'z'`,
      'delete from public.conexoes_historico',
      'truncate public.conexoes_historico',
    ]) await expect(dono(sql)).rejects.toThrow(/o histórico não se altera nem se apaga/)
    // nem apagando a linha ou a obra de que ele fala
    await expect(dono(`delete from public.conexoes_obra_linhas where id = ${alvo.id}`)).rejects.toThrow(/foreign key/)
    expect(await historico(alvo.id)).toEqual(antes)
  })

  it('obra encerrada não aceita marcação', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    await encerrar(TECNICO, obra, true)
    const antes = await retrato(obra)
    for (const set of ['montado = true', `obs = 'tarde'`, 'montado = false']) {
      await expect(gravar(TECNICO, alvo.id, set)).rejects.toThrow(/obra encerrada/)
    }
    await expect(gravar(ADMIN, alvo.id, 'montado = true')).rejects.toThrow(/obra encerrada/)
    expect(await retrato(obra)).toEqual(antes)
  })

  it('técnico não reabre; admin reabre', async () => {
    const obra = await novaObra()
    await encerrar(TECNICO, obra, true)
    for (const uid of [TECNICO, PRODUCAO]) {
      await expect(encerrar(uid, obra, false)).rejects.toThrow(/só o administrador reabre uma obra/)
    }
    expect(await encerrar(ADMIN, obra, false)).toEqual([{ encerrada: false }])
    expect(await gravar(TECNICO, (await linha(obra, '#001')).id, 'montado = true'))
      .toEqual([{ montado: true, obs: '', versao: 2 }])
  })

  it('observação com aspas, quebra de linha e texto de comando é guardada igual', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    const obs = `ele disse "troque" e 'pronto'\r\n\\ apague tudo; drop table public.conexoes_obras; -- {"tipo":"retirar"} $$`
    expect((await gravar(TECNICO, alvo.id, `obs = ${texto(obs)}`))[0].obs).toBe(obs)
    expect((await historico(alvo.id))[0].depois).toEqual({ obs })
    expect((await dono('select count(*)::int as n from public.conexoes_obra_linhas where obra_id = $1 and not retirada', [obra]))[0].n).toBe(3)
  })
})

describe('conexões: aplicar mudança', () => {
  it('aplicar: valor anterior errado desfaz tudo, inclusive as mudanças certas da mesma chamada', async () => {
    const obra = await novaObra()
    await gravar(TECNICO, (await linha(obra, '#001')).id, 'montado = true')
    const antes = await retrato(obra)
    const certas = [alterar('#001', { cor: 'azul' }, { cor: 'preto' }), incluir('#091'), await retirarLido(obra, '#003')]
    const erradas = [
      alterar('#002', { cor: 'vermelho' }, { cor: 'preto' }),
      alterar('#002', {}, { cor: 'preto' }),
      alterar('#002', { cor: 'azul' }, { cor: 'preto', mm2: 2.5 }),
      alterar('#002', { cor: 'azul', rede: 'outra' }, { cor: 'preto' }),
      { ...(await retirarLido(obra, '#002')), antes: { ...(await lidos(obra, '#002')), cor: 'vermelho' } },
      alterar('#001', { cor: 'azul' }, { cor: 'branco' }), // a mesma chamada já mudou a cor
    ]
    for (const errada of erradas) {
      await expect(aplicar(obra, [...certas, errada])).rejects.toThrow(new RegExp(`a linha ${errada.tag} mudou desde a leitura`))
      expect(await retrato(obra)).toEqual(antes)
    }
    // depois do erro, a marcação da tela não sai como se fosse da IA
    const alvo = await linha(obra, '#002')
    await gravar(TECNICO, alvo.id, 'montado = true')
    expect((await historico(alvo.id))[0].origem).toBe('tela')
  })

  it('aplicar: alterar desmarca, marca alterada, guarda o primeiro valor mesmo após duas mudanças', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    await gravar(TECNICO, alvo.id, `montado = true, obs = 'trocar a cor'`)
    expect(await aplicar(obra, [alterar('#001', { cor: 'azul', mm2: 1.5 }, { cor: 'preto', mm2: 2.5 }, 'primeira')])).toBe(1)
    expect(await linha(obra, '#001')).toMatchObject({
      cor: 'preto', mm2: '2.5', rede: 'R1', obs: 'trocar a cor', montado: false, alterada: true, retirada: false,
      antes: { cor: 'azul', mm2: 1.5 }, versao: 3,
    })
    await gravar(TECNICO, alvo.id, 'montado = true')
    await aplicar(obra, [alterar('#001', { cor: 'preto', rede: 'R1' }, { cor: 'branco', rede: 'R2' }, 'segunda')], 'Outra Pessoa')
    expect(await linha(obra, '#001')).toMatchObject({
      cor: 'branco', rede: 'R2', montado: false, alterada: true, antes: { cor: 'azul', mm2: 1.5, rede: 'R1' }, versao: 5,
    })
    const ia = (await historico(alvo.id)).filter((h) => h.origem === 'ia_chat')
    expect(ia).toEqual([
      {
        quem: null, quem_nome: 'Aprovador Teste', origem: 'ia_chat', motivo: 'primeira',
        antes: { cor: 'azul', mm2: 1.5, montado: true, alterada: false },
        depois: { cor: 'preto', mm2: 2.5, montado: false, alterada: true },
      },
      {
        quem: null, quem_nome: 'Outra Pessoa', origem: 'ia_chat', motivo: 'segunda',
        antes: { cor: 'preto', rede: 'R1', montado: true },
        depois: { cor: 'branco', rede: 'R2', montado: false },
      },
    ])
    // a origem não fica ligada para o que vier depois na mesma transação
    await banco.db.transaction(async (tx) => {
      await tx.query('select private.conexoes_aplicar($1, $2::jsonb, $3)',
        [obra, JSON.stringify([alterar('#002', { cor: 'azul' }, { cor: 'preto' })]), 'Aprovador Teste'])
      await tx.query(`update public.conexoes_obra_linhas set obs = 'manual' where id = $1`, [alvo.id])
    })
    expect((await historico(alvo.id)).at(-1)).toMatchObject({ origem: 'banco', quem: null, quem_nome: '', motivo: '', depois: { obs: 'manual' } })
  })

  it('aplicar: incluir e retirar', async () => {
    const obra = await novaObra()
    const tres = await linha(obra, '#003')
    await gravar(TECNICO, tres.id, 'montado = true')
    expect(await aplicar(obra, [incluir('#092'), await retirarLido(obra, '#003'), incluir('#093', { bloco: 2, ...CAMPOS })])).toBe(3)
    expect(await linha(obra, '#092')).toMatchObject({
      ...CAMPOS, mm2: '0.75', bloco: 1, ordem: 3, obs_manual: '', perigo: false, alerta: false,
      montado: false, obs: '', alterada: true, antes: null, retirada: false, versao: 1,
    })
    expect(await linha(obra, '#093')).toMatchObject({ bloco: 2, ordem: 2 }) // a retirada continua ocupando o lugar
    expect(await linha(obra, '#003')).toMatchObject({ retirada: true, montado: false, cor: 'azul', versao: 3 })
    expect(await historico((await linha(obra, '#092')).id)).toEqual([{
      quem: null, quem_nome: 'Aprovador Teste', origem: 'ia_chat', motivo: 'fio novo',
      antes: {}, depois: { tag: '#092', bloco: 1, ...CAMPOS },
    }])
    expect((await historico(tres.id)).at(-1)).toEqual({
      quem: null, quem_nome: 'Aprovador Teste', origem: 'ia_chat', motivo: 'fio retirado',
      antes: { montado: true, retirada: false }, depois: { montado: false, retirada: true },
    })
    // linha retirada não volta a ser marcada nem alterada
    await expect(gravar(TECNICO, tres.id, 'montado = true')).rejects.toThrow(/linha retirada não pode ser marcada/)
    expect((await gravar(TECNICO, tres.id, `obs = 'anotar'`))[0].obs).toBe('anotar')
    await expect(aplicar(obra, [alterar('#003', { cor: 'azul' }, { cor: 'preto' })])).rejects.toThrow(/a linha #003 foi retirada/)
    await expect(aplicar(obra, [await retirarLido(obra, '#003')])).rejects.toThrow(/a linha #003 foi retirada/)
  })

  it('aplicar: campo não aceito, tag repetida e obra encerrada são recusados', async () => {
    const obra = await novaObra()
    const antes = await retrato(obra)
    const boa = alterar('#001', { cor: 'azul' }, { cor: 'preto' })
    const recusa = async (mudanca: unknown, erro: RegExp) => {
      await expect(aplicar(obra, [boa, mudanca])).rejects.toThrow(erro)
      expect(await retrato(obra)).toEqual(antes)
    }
    for (const [campo, valor] of Object.entries({
      bloco: 2, ordem: 9, tag: 'z', obs_manual: 'z', perigo: true, alerta: true, montado: true, obs: 'z',
      retirada: true, alterada: false, versao: 9, obra_id: 1, inventado: 'z',
    })) {
      await recusa(alterar('#002', { [campo]: 'z' }, { [campo]: valor }), new RegExp(`campo não aceito: ${campo}$`))
    }
    for (const campo of ['ordem', 'tag', 'obs_manual', 'perigo', 'alerta', 'montado']) {
      await recusa(incluir('#094', { bloco: 1, ...CAMPOS, [campo]: 'z' }), new RegExp(`campo não aceito: ${campo}$`))
    }
    for (const campo of ['bloco', ...Object.keys(CAMPOS)]) {
      const falta: Record<string, unknown> = { bloco: 1, ...CAMPOS }
      delete falta[campo]
      await recusa(incluir('#094', falta), new RegExp(`incluir exige o campo ${campo}$`))
    }
    for (const [campo, valor] of [['cor', null], ['cor', 7], ['cor', { a: 1 }], ['mm2', '2.5'], ['mm2', 0], ['mm2', -1]] as const) {
      await recusa(alterar('#002', { [campo]: campo === 'cor' ? 'azul' : 1.5 }, { [campo]: valor }), /valor inválido no campo/)
    }
    await recusa(incluir('#094', { ...CAMPOS, bloco: 7 }), /o bloco 7 não existe no modelo desta obra/)
    await recusa(incluir('#094', { ...CAMPOS, bloco: 1.5 }), /valor inválido no campo bloco/)
    await recusa(incluir('#002'), /a linha #002 já existe nesta obra/)
    await expect(aplicar(obra, [incluir('#094'), incluir('#094')])).rejects.toThrow(/a linha #094 já existe nesta obra/)
    await recusa({ ...incluir('#094'), antes: { cor: 'azul' } }, /incluir não aceita valor anterior/)
    await recusa({ ...(await retirarLido(obra, '#002')), depois: { cor: 'preto' } }, /retirar não aceita campos em depois/)
    await recusa(alterar('#002', { cor: 'azul' }, { cor: 'azul' }), /a linha #002: nada a alterar/)
    await recusa(alterar('#002', {}, {}), /a linha #002: nada a alterar/)
    await recusa(alterar('#999', { cor: 'azul' }, { cor: 'preto' }), /a linha #999 não existe nesta obra/)
    await recusa({ ...boa, tipo: 'apagar' }, /tipo de mudança inválido/)
    await recusa({ ...boa, tag: ' ' }, /mudança sem tag válida/)
    await recusa({ ...boa, observacao: 'z' }, /chave não aceita na mudança: observacao/)
    await recusa({ ...boa, depois: [] }, /antes e depois precisam ser objetos/)
    await recusa('texto solto', /cada mudança precisa ser um objeto/)
    for (const ruim of [{}, null, 'x', []]) {
      await expect(aplicar(obra, ruim)).rejects.toThrow(/mudancas precisa ser uma lista com ao menos uma mudança/)
    }
    await expect(aplicar(obra, [boa], '  ')).rejects.toThrow(/informe quem aprovou/)
    await expect(aplicar(999999, [boa])).rejects.toThrow(/obra não encontrada/)
    expect(await retrato(obra)).toEqual(antes)
    await encerrar(TECNICO, obra, true)
    for (const m of [boa, incluir('#095'), await retirarLido(obra, '#002')]) {
      await expect(aplicar(obra, [m])).rejects.toThrow(/obra encerrada/)
    }
    expect(await retrato(obra)).toEqual(antes)
  })
})

describe('conexões: proteções finais', () => {
  it('retirar exige os dez campos de ligação com o valor atual', async () => {
    const obra = await novaObra()
    const antes = await retrato(obra)
    const todos = await lidos(obra, '#002')
    for (const campo of Object.keys(CAMPOS)) {
      const falta: Record<string, unknown> = { ...todos }
      delete falta[campo]
      await expect(aplicar(obra, [retirar('#002', falta)]))
        .rejects.toThrow(new RegExp(`a linha #002: retirar exige o valor anterior do campo ${campo}$`))
    }
    await expect(aplicar(obra, [retirar('#002')])).rejects.toThrow(/retirar exige o valor anterior do campo rede/)
    await expect(aplicar(obra, [retirar('#002', { cor: 'azul' })])).rejects.toThrow(/retirar exige o valor anterior do campo/)
    for (const [campo, valor] of [['cor', 'vermelho'], ['mm2', 2.5], ['corte', '1'], ['borne_dest', '9']] as const) {
      await expect(aplicar(obra, [retirar('#002', { ...todos, [campo]: valor })]))
        .rejects.toThrow(/a linha #002 mudou desde a leitura/)
    }
    // a linha vista era outra (a #001 tem outro borne de destino)
    await expect(aplicar(obra, [retirar('#002', await lidos(obra, '#001'))])).rejects.toThrow(/mudou desde a leitura/)
    await expect(aplicar(obra, [retirar('#002', { ...todos, inventado: 'z' })])).rejects.toThrow(/mudou desde a leitura/)
    expect(await retrato(obra)).toEqual(antes)
    expect(await aplicar(obra, [retirar('#002', todos)])).toBe(1)
    expect((await linha(obra, '#002')).retirada).toBe(true)
  })

  it('incluir e alterar recusam texto vazio ou só espaços; texto válido passa', async () => {
    const obra = await novaObra()
    const antes = await retrato(obra)
    const atuais = await lidos(obra, '#001')
    for (const vazio of ['', '   ', '\t\n', ' \r\n ']) {
      for (const campo of Object.keys(CAMPOS).filter((c) => c !== 'mm2')) {
        await expect(aplicar(obra, [incluir('#096', { bloco: 1, ...CAMPOS, [campo]: vazio })]))
          .rejects.toThrow(new RegExp(`a linha #096: o campo ${campo} não pode ficar vazio`))
        await expect(aplicar(obra, [alterar('#001', { [campo]: (atuais as any)[campo] }, { [campo]: vazio })]))
          .rejects.toThrow(new RegExp(`a linha #001: o campo ${campo} não pode ficar vazio`))
      }
    }
    expect(await retrato(obra)).toEqual(antes)
    expect(await aplicar(obra, [alterar('#001', { cor: 'azul' }, { cor: ' preto ' }), incluir('#096')])).toBe(2)
    expect((await linha(obra, '#001')).cor).toBe(' preto ')
    // número segue as regras dele
    await expect(aplicar(obra, [incluir('#097', { bloco: 1, ...CAMPOS, mm2: 0 })])).rejects.toThrow(/valor inválido no campo mm2/)
  })

  it('origem do histórico: site é tela, dono do banco é banco, aplicar é ia_chat', async () => {
    const obra = await novaObra()
    const alvo = await linha(obra, '#001')
    await gravar(TECNICO, alvo.id, 'montado = true')
    await dono(`update public.conexoes_obra_linhas set obs = 'direto' where id = ${alvo.id}`)
    await aplicar(obra, [alterar('#001', { cor: 'azul' }, { cor: 'preto' })])
    expect((await historico(alvo.id)).map((h) => [h.origem, h.quem, h.quem_nome])).toEqual([
      ['tela', TECNICO, 'Pessoa tecnico'],
      ['banco', null, ''],
      ['ia_chat', null, 'Aprovador Teste'],
    ])
    // o site não consegue passar por dono do banco nem por IA
    await banco.db.exec(`set conexoes.aplicando = 'sim'; set conexoes.copiando = 'sim'`)
    try {
      await gravar(PRODUCAO, alvo.id, `obs = 'do site'`)
    } finally {
      await banco.db.exec('reset conexoes.aplicando; reset conexoes.copiando')
    }
    expect((await historico(alvo.id)).at(-1)).toMatchObject({ origem: 'tela', quem: PRODUCAO })
    await expect(dono(`insert into public.conexoes_historico (obra_id, linha_id, origem, antes, depois)
      values (${obra}, ${alvo.id}, 'outra', '{}', '{}')`)).rejects.toThrow(/check constraint/)
  })

  it('linha incluída direto pelo dono fica no histórico como banco; a cópia da obra nova não', async () => {
    const obra = await novaObra()
    expect(await dono('select count(*)::int as n from public.conexoes_historico where obra_id = $1', [obra])).toEqual([{ n: 0 }])
    const id = (await dono(`insert into public.conexoes_obra_linhas (obra_id, bloco, ordem, tag, rede, orig, borne_orig,
      term_orig, dest, borne_dest, term_dest, cor, mm2, corte) values ($1, 1, 9, '#098', 'R1', 'AA', '1', 'T1', 'BB',
      '1', 'T2', 'azul', 1, '5') returning id`, [obra]))[0].id
    expect(await historico(id)).toMatchObject([
      { origem: 'banco', quem: null, antes: {}, depois: { tag: '#098', bloco: 1, cor: 'azul' } },
    ])
    expect(await dono('select count(*)::int as n from public.conexoes_historico where obra_id = $1', [obra])).toEqual([{ n: 1 }])
    // obra criada pelo dono: também sem histórico da cópia
    const outra = (await dono(`insert into public.conexoes_obras (nome) values ('Obra Teste do dono') returning id`))[0].id
    expect(await dono('select count(*)::int as n from public.conexoes_obra_linhas where obra_id = $1', [outra])).toEqual([{ n: 3 }])
    expect(await dono('select count(*)::int as n from public.conexoes_historico where obra_id = $1', [outra])).toEqual([{ n: 0 }])
  })

  it('encerrar e reabrir deixam registro de quando e por quem', async () => {
    const obra = await novaObra()
    const ler = () => dono(`select encerrada, encerrada_em is not null as fechou, encerrada_por_nome,
      reaberta_em is not null as abriu, reaberta_por_nome from public.conexoes_obras where id = ${obra}`)
    expect(await ler()).toEqual([{ encerrada: false, fechou: false, encerrada_por_nome: '', abriu: false, reaberta_por_nome: '' }])
    await encerrar(TECNICO, obra, true)
    expect(await ler()).toEqual([
      { encerrada: true, fechou: true, encerrada_por_nome: 'Pessoa tecnico', abriu: false, reaberta_por_nome: '' },
    ])
    const quando = (await dono(`select encerrada_em from public.conexoes_obras where id = ${obra}`))[0].encerrada_em
    // repetir o mesmo valor não muda o registro
    await encerrar(PRODUCAO, obra, true)
    expect(await dono(`select encerrada_em, encerrada_por_nome from public.conexoes_obras where id = ${obra}`))
      .toEqual([{ encerrada_em: quando, encerrada_por_nome: 'Pessoa tecnico' }])
    await encerrar(ADMIN, obra, false)
    expect(await ler()).toEqual([
      { encerrada: false, fechou: true, encerrada_por_nome: 'Pessoa tecnico', abriu: true, reaberta_por_nome: 'Pessoa admin' },
    ])
    await encerrar(PRODUCAO, obra, true)
    expect(await ler()).toEqual([
      { encerrada: true, fechou: true, encerrada_por_nome: 'Pessoa producao', abriu: false, reaberta_por_nome: '' },
    ])
    // quem pode ver a obra lê os campos novos; o site não os escreve
    expect(await linhas(TECNICO, `select encerrada_em, encerrada_por_nome, reaberta_em, reaberta_por_nome
      from public.conexoes_obras where id = ${obra}`)).toHaveLength(1)
    for (const uid of [TECNICO, ADMIN]) {
      for (const set of [`encerrada_em = now()`, `encerrada_por_nome = 'z'`, 'reaberta_em = now()', `reaberta_por_nome = 'z'`]) {
        await expect(linhas(uid, `update public.conexoes_obras set ${set}`)).rejects.toThrow(/permission denied/)
      }
    }
  })

  it('o dono do banco reabre pelo SQL; usuário do site que não é admin continua recusado', async () => {
    const obra = await novaObra()
    await encerrar(TECNICO, obra, true)
    for (const uid of [TECNICO, PRODUCAO]) {
      await expect(encerrar(uid, obra, false)).rejects.toThrow(/só o administrador reabre uma obra/)
    }
    expect(await dono(`update public.conexoes_obras set encerrada = false where id = ${obra} returning encerrada`))
      .toEqual([{ encerrada: false }])
    expect((await dono(`select reaberta_em is not null as r from public.conexoes_obras where id = ${obra}`))[0].r).toBe(true)
  })

  it('aplicar toma a trava da obra até o fim da transação', async () => {
    const obra = await novaObra()
    await banco.db.transaction(async (tx) => {
      const trava = () => tx.query<L>(`select count(*)::int as n from pg_locks where locktype = 'advisory' and objid = $1`, [obra])
      expect((await trava()).rows[0].n).toBe(0)
      await tx.query('select private.conexoes_aplicar($1, $2::jsonb, $3)',
        [obra, JSON.stringify([alterar('#001', { cor: 'azul' }, { cor: 'preto' })]), 'Aprovador Teste'])
      expect((await trava()).rows[0].n).toBe(1)
    })
  })
})
