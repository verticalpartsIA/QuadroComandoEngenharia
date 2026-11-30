// Regras do banco das telas de produção. Componentes e ligações são inventados: a fiação real não entra no repositório.
import { beforeAll, beforeEach, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const CLIENTE = '00000000-0000-0000-0000-000000000001'
const TECNICO = '00000000-0000-0000-0000-000000000002'
const PENDENTE = '00000000-0000-0000-0000-000000000003'
const SUSPENSO = '00000000-0000-0000-0000-000000000004'
const PRODUCAO = '00000000-0000-0000-0000-000000000005'

type Linha = Record<string, unknown> & { id: number }

let banco: Banco
let aa = 0
/** Bornes por nome, ex.: borne['AA 1']. */
const borne: Record<string, number> = {}
let fio: Linha
let contato: Linha

const linhas = async (uid: string | null, sql: string) => (await banco.como<Linha>(uid, sql)).rows
const um = async (uid: string, sql: string) => (await linhas(uid, sql))[0]

const criarLigacao = (a: string, b: string, extra: Record<string, string> = {}) => {
  const campos = { borne_a: `${borne[a]}`, borne_b: `${borne[b]}`, tipo: `'fio'`, ...extra }
  return um(
    ADMIN,
    `insert into public.quadro_ligacoes (${Object.keys(campos).join(', ')})
     values (${Object.values(campos).join(', ')}) returning *`,
  )
}

const mudar = (id: number, set: string, uid = ADMIN) =>
  linhas(uid, `update public.quadro_ligacoes set ${set} where id = ${id} returning *`)

const confirmar = async (id: number) => (await mudar(id, `situacao = 'confirmada'`))[0]

const ids = async (uid: string) =>
  (await linhas(uid, 'select id from public.quadro_ligacoes order by id')).map((l) => l.id)

const criarTexto = (alvo: 'componente_id' | 'borne_id', id: number) =>
  um(ADMIN, `insert into public.quadro_textos (${alvo}, texto) values (${id}, 'Texto inventado') returning *`)

const mudarTexto = (id: number, set: string, uid = ADMIN) =>
  linhas(uid, `update public.quadro_textos set ${set} where id = ${id} returning *`)

const incompletos = async (uid: string | null) =>
  (await banco.como<{ quadro_bornes_incompletos: number }>(uid, 'select * from public.quadro_bornes_incompletos()'))
    .rows.map((l) => l.quadro_bornes_incompletos)

beforeAll(async () => {
  banco = await criarBanco()
  const pessoas: [string, string, string | null, string | null][] = [
    [ADMIN, 'admin', 'aprovado', 'admin'],
    [CLIENTE, 'cliente', 'aprovado', 'cliente'],
    [TECNICO, 'tecnico', 'aprovado', 'tecnico'],
    [PENDENTE, 'pendente', null, null],
    [SUSPENSO, 'suspenso', 'suspenso', 'tecnico'],
    [PRODUCAO, 'producao', 'aprovado', 'producao'],
  ]
  for (const [id, nome, status, role] of pessoas) {
    await banco.novo(id, `${nome}@exemplo.test`, { full_name: nome })
    if (status) await banco.db.exec(`update public.profiles set status = '${status}', role = '${role}' where id = '${id}'`)
  }

  for (const codigo of ['AA', 'BB']) {
    const c = await um(
      ADMIN,
      `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis)
       values ('${codigo}', 'Componente ${codigo}', 'contatos', '{1}') returning *`,
    )
    if (codigo === 'AA') aa = c.id
    for (const [i, marcacao] of ['1', '2', '12'].entries()) {
      const b = await um(
        ADMIN,
        `insert into public.quadro_bornes (componente_id, marcacao, par, lado)
         values (${c.id}, '${marcacao}', ${i}, 0) returning *`,
      )
      borne[`${codigo} ${marcacao}`] = b.id
    }
  }
  await um(
    ADMIN,
    `insert into public.quadro_referencias (nivel, tipo, documento, pagina)
     values (1, 'manual', 'Documento inventado', '1') returning *`,
  )
})

beforeEach(async () => {
  await banco.db.exec('delete from public.quadro_ligacoes; delete from public.quadro_textos')
  fio = await criarLigacao('AA 1', 'BB 1')
  contato = await criarLigacao('AA 2', 'BB 2', { tipo: `'contato'`, fechado_em: `'{viagem}'` })
})

describe('quadro', () => {
  it('ligação nova nunca nasce confirmada', async () => {
    const l = await criarLigacao('AA 12', 'BB 12', { situacao: `'confirmada'` })
    expect(l).toMatchObject({
      situacao: 'a_conferir', confirmada_por: null, confirmada_por_nome: null, confirmada_em: null, versao: 0,
    })
    expect(await linhas(ADMIN, 'select * from public.quadro_ligacao_versoes')).toEqual([])
  })

  it.each([
    ['em_conflito', 'em_conflito'],
    ['arquivada', 'a_conferir'],
    ['a_conferir', 'a_conferir'],
  ])('ligação inserida como %s nasce %s', async (pedida, nasce) => {
    const l = await criarLigacao('AA 12', 'BB 12', { situacao: `'${pedida}'` })
    expect(l).toMatchObject({ situacao: nasce })
  })

  it('técnico e produção não recebem linha nem destino não confirmado', async () => {
    for (const uid of [TECNICO, PRODUCAO]) expect(await linhas(uid, 'select * from public.quadro_ligacoes')).toEqual([])
    await confirmar(fio.id)
    for (const uid of [TECNICO, PRODUCAO]) expect(await ids(uid)).toEqual([fio.id])
    expect(await ids(ADMIN)).toEqual([fio.id, contato.id])
  })

  it('técnico e produção leem componentes, bornes e referências', async () => {
    for (const uid of [TECNICO, PRODUCAO, ADMIN]) {
      expect(await linhas(uid, 'select * from public.quadro_componentes')).toHaveLength(2)
      expect(await linhas(uid, 'select * from public.quadro_bornes')).toHaveLength(6)
      expect(await linhas(uid, 'select * from public.quadro_referencias')).toHaveLength(1)
    }
  })

  it('em_conflito e arquivada ficam ocultas para o técnico', async () => {
    await confirmar(fio.id)
    await confirmar(contato.id)
    await mudar(fio.id, `situacao = 'em_conflito'`)
    await mudar(contato.id, `situacao = 'arquivada'`)
    expect(await ids(TECNICO)).toEqual([])
    expect(await ids(PRODUCAO)).toEqual([])
    expect(await linhas(ADMIN, 'select confirmada_por, confirmada_por_nome, confirmada_em from public.quadro_ligacoes'))
      .toEqual(Array(2).fill({ confirmada_por: null, confirmada_por_nome: null, confirmada_em: null }))
  })

  it('cliente, pendente e suspenso não leem nada', async () => {
    // tudo confirmado, para o vazio vir do perfil e não da situação
    await confirmar(fio.id)
    const t = await criarTexto('componente_id', aa)
    await mudarTexto(t.id, `situacao = 'confirmada'`)
    expect(await linhas(TECNICO, 'select * from public.quadro_textos')).toHaveLength(1)
    for (const uid of [CLIENTE, PENDENTE, SUSPENSO]) {
      for (const tabela of ['componentes', 'bornes', 'ligacoes', 'textos', 'referencias', 'ligacao_notas', 'ligacao_versoes']) {
        expect(await linhas(uid, `select * from public.quadro_${tabela}`)).toEqual([])
      }
    }
  })

  it.each([
    ['componentes'], ['bornes'], ['ligacoes'], ['textos'], ['referencias'], ['ligacao_notas'], ['ligacao_versoes'],
  ])('visitante é recusado em quadro_%s', async (tabela) => {
    await expect(banco.como(null, `select * from public.quadro_${tabela}`)).rejects.toThrow(/permission denied/)
  })

  it('técnico não cria nem confirma', async () => {
    const t = await criarTexto('componente_id', aa)
    for (const uid of [TECNICO, PRODUCAO]) {
      for (const sql of [
        `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis) values ('CC', 'C', 'carga', '{1}')`,
        `insert into public.quadro_bornes (componente_id, marcacao, par, lado) values (${aa}, '3', 9, 0)`,
        `insert into public.quadro_ligacoes (borne_a, borne_b, tipo) values (${borne['AA 1']}, ${borne['BB 2']}, 'fio')`,
        `insert into public.quadro_textos (borne_id, texto) values (${borne['AA 1']}, 'x')`,
        `insert into public.quadro_referencias (nivel, tipo, documento, pagina) values (1, 'manual', 'D', '2')`,
      ]) {
        await expect(banco.como(uid, sql)).rejects.toThrow(/row-level security/)
      }
      expect(await mudar(fio.id, `situacao = 'confirmada'`, uid)).toEqual([])
      expect(await mudarTexto(t.id, `situacao = 'confirmada'`, uid)).toEqual([])
      expect(await linhas(uid, `update public.quadro_componentes set nome = 'x' returning *`)).toEqual([])
      expect(await linhas(uid, `update public.quadro_bornes set lado = 1 returning *`)).toEqual([])
      expect(await linhas(uid, `update public.quadro_referencias set pagina = '9' returning *`)).toEqual([])
    }
    expect(await um(ADMIN, `select situacao from public.quadro_ligacoes where id = ${fio.id}`))
      .toEqual({ situacao: 'a_conferir' })
  })

  it('confirmar grava quem, quando e a versão', async () => {
    const c = await confirmar(fio.id)
    expect(c).toMatchObject({ situacao: 'confirmada', confirmada_por: ADMIN, confirmada_por_nome: 'admin', versao: 1 })
    expect(c.confirmada_em).toBeTruthy()
    const h = await linhas(ADMIN, 'select ligacao_id, versao, dados from public.quadro_ligacao_versoes')
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({
      ligacao_id: fio.id,
      versao: 1,
      dados: { borne_a: borne['AA 1'], borne_b: borne['BB 1'], tipo: 'fio', confirmada_por: ADMIN, versao: 1 },
    })
  })

  it.each([
    ['confirmada_por', `'${CLIENTE}'`],
    ['confirmada_por_nome', `'outro'`],
    ['confirmada_em', 'now()'],
    ['versao', '9'],
  ])('ninguém forja %s', async (coluna, valor) => {
    const t = await criarTexto('componente_id', aa)
    await expect(mudar(fio.id, `${coluna} = ${valor}`)).rejects.toThrow(/permission denied/)
    await expect(criarLigacao('AA 12', 'BB 12', { [coluna]: valor })).rejects.toThrow(/permission denied/)
    if (coluna !== 'versao') {
      await expect(mudarTexto(t.id, `${coluna} = ${valor}`)).rejects.toThrow(/permission denied/)
    }
  })

  // Editor SQL e chave de serviço passam por cima do RLS: o gatilho é a última barreira contra confirmar sem autor.
  const comoServico = async (uid: string | null, sql: string) => {
    await banco.db.exec(`set test.uid = '${uid ?? ''}'`)
    try {
      return await banco.db.query<Linha>(sql)
    } finally {
      await banco.db.exec(`set test.uid = ''`)
    }
  }

  it.each([
    ['sem sessão', null],
    ['com sessão de técnico', TECNICO],
    ['com sessão de suspenso', SUSPENSO],
  ])('confirmar ligação %s, por fora do RLS, é recusado', async (_, uid) => {
    await expect(comoServico(uid, `update public.quadro_ligacoes set situacao = 'confirmada'`))
      .rejects.toThrow(/administrador/)
    expect(await linhas(ADMIN, 'select situacao from public.quadro_ligacoes order by id'))
      .toEqual([{ situacao: 'a_conferir' }, { situacao: 'a_conferir' }])
    expect(await linhas(ADMIN, 'select * from public.quadro_ligacao_versoes')).toEqual([])
  })

  it.each([
    ['sem sessão', null],
    ['com sessão de técnico', TECNICO],
    ['com sessão de suspenso', SUSPENSO],
  ])('confirmar texto %s, por fora do RLS, é recusado', async (_, uid) => {
    const t = await criarTexto('componente_id', aa)
    await expect(comoServico(uid, `update public.quadro_textos set situacao = 'confirmada' where id = ${t.id}`))
      .rejects.toThrow(/administrador/)
    expect(await linhas(ADMIN, 'select situacao from public.quadro_textos')).toEqual([{ situacao: 'a_conferir' }])
  })

  it('por fora do RLS, sem sessão, ainda se pode tirar do ar e mudar o que não confirma', async () => {
    await confirmar(fio.id)
    const t = await criarTexto('componente_id', aa)
    await mudarTexto(t.id, `situacao = 'confirmada'`)
    const [l] = (await comoServico(null, `update public.quadro_ligacoes set situacao = 'arquivada' where id = ${fio.id} returning *`)).rows
    expect(l).toMatchObject({ situacao: 'arquivada', confirmada_por: null })
    const [x] = (await comoServico(null, `update public.quadro_textos set situacao = 'em_conflito' returning *`)).rows
    expect(x).toMatchObject({ situacao: 'em_conflito', confirmada_por: null })
  })

  it('por fora do RLS, com sessão de administrador, confirmar grava o autor', async () => {
    const [l] = (await comoServico(ADMIN, `update public.quadro_ligacoes set situacao = 'confirmada' where id = ${fio.id} returning *`)).rows
    expect(l).toMatchObject({ situacao: 'confirmada', confirmada_por: ADMIN, versao: 1 })
  })

  it('mudar uma confirmada a tira do ar e preserva o histórico', async () => {
    await mudar(fio.id, 'comprimento_cm = 100')
    await confirmar(fio.id)
    const [r] = await mudar(fio.id, 'comprimento_cm = 200')
    expect(r).toMatchObject({
      situacao: 'a_conferir', confirmada_por: null, confirmada_por_nome: null, confirmada_em: null, versao: 1,
    })
    expect(await ids(TECNICO)).toEqual([])
    const h = await linhas(ADMIN, `select versao, dados -> 'comprimento_cm' as cm from public.quadro_ligacao_versoes`)
    expect(h).toEqual([{ versao: 1, cm: 100 }])

    expect(await confirmar(fio.id)).toMatchObject({ versao: 2 })
    expect(await linhas(ADMIN, 'select versao from public.quadro_ligacao_versoes order by versao'))
      .toEqual([{ versao: 1 }, { versao: 2 }])
  })

  // cada coluna de conteúdo derruba a confirmação, mesmo que o pedido repita "confirmada"
  it.each([
    ['fio', 'borne_a'], ['fio', 'borne_b'], ['fio', 'tipo'], ['contato', 'fechado_em'],
    ['fio', 'cor'], ['fio', 'secao_mm2'], ['fio', 'comprimento_cm'], ['fio', 'numero_lista'],
  ])('mudar no %s confirmado a coluna %s derruba a confirmação', async (qual, coluna) => {
    const valores: Record<string, string> = {
      borne_a: `${borne['AA 12']}`, borne_b: `${borne['BB 12']}`, tipo: `'jumper'`, fechado_em: `'{parado}'`,
      cor: `'azul'`, secao_mm2: '1.5', comprimento_cm: '30', numero_lista: '7',
    }
    const { id } = qual === 'fio' ? fio : contato
    await confirmar(id)
    const [r] = await mudar(id, `${coluna} = ${valores[coluna]}, situacao = 'confirmada'`)
    expect(r).toMatchObject({ situacao: 'a_conferir', confirmada_por: null, confirmada_em: null })
    expect(await ids(TECNICO)).toEqual([])
  })

  it('observação de conferência não derruba a confirmação', async () => {
    await confirmar(fio.id)
    const [r] = await mudar(fio.id, `observacao_confirmacao = 'visto', foto_path = 'teste/foto.jpg'`)
    expect(r).toMatchObject({ situacao: 'confirmada', confirmada_por: ADMIN, versao: 1 })
    expect(await ids(TECNICO)).toEqual([fio.id])
  })

  it('foto e observação antigas não passam para a confirmação seguinte; o histórico as guarda', async () => {
    await mudar(fio.id, 'comprimento_cm = 100')
    await mudar(fio.id, `situacao = 'confirmada', observacao_confirmacao = 'visto', foto_path = 'teste/antiga.jpg'`)

    const [demovida] = await mudar(fio.id, 'comprimento_cm = 200')
    expect(demovida).toMatchObject({ situacao: 'a_conferir', observacao_confirmacao: '', foto_path: null })
    expect(await confirmar(fio.id)).toMatchObject({ versao: 2, observacao_confirmacao: '', foto_path: null })
    expect(
      await linhas(
        ADMIN,
        `select dados ->> 'observacao_confirmacao' as observacao, dados ->> 'foto_path' as foto
         from public.quadro_ligacao_versoes order by versao`,
      ),
    ).toEqual([{ observacao: 'visto', foto: 'teste/antiga.jpg' }, { observacao: '', foto: null }])

    // o que vem no próprio pedido que confirma continua valendo
    await mudar(fio.id, `situacao = 'a_conferir'`)
    expect(
      (await mudar(fio.id, `situacao = 'confirmada', observacao_confirmacao = 'revisto', foto_path = 'teste/nova.jpg'`))[0],
    ).toMatchObject({ versao: 3, observacao_confirmacao: 'revisto', foto_path: 'teste/nova.jpg' })
  })

  it.each([
    [`'contato'`, `'{}'`],
    [`'fio'`, `'{viagem}'`],
    [`'jumper'`, `'{parado}'`],
    [`'contato'`, `'{outro}'`],
    [`'contato'`, 'array[null]::text[]'],
  ])('contato sem estado e fio com estado são recusados (%s, %s)', async (tipo, fechado_em) => {
    await expect(criarLigacao('AA 12', 'BB 12', { tipo, fechado_em })).rejects.toThrow(/check constraint/)
  })

  it('recusa estado nulo, ligação de um borne nele mesmo e valor fora da lista', async () => {
    await expect(criarLigacao('AA 12', 'BB 12', { fechado_em: 'null' })).rejects.toThrow(/not-null constraint/)
    await expect(criarLigacao('AA 1', 'AA 1')).rejects.toThrow(/check constraint/)
    await expect(criarLigacao('AA 12', 'BB 12', { tipo: `'solda'` })).rejects.toThrow(/check constraint/)
    await expect(mudar(fio.id, `situacao = 'aprovada'`)).rejects.toThrow(/check constraint/)
  })

  it('ramos ocultos: devolve só ids de borne, sem arquivadas', async () => {
    const todos = [borne['AA 1'], borne['AA 2'], borne['BB 1'], borne['BB 2']].sort((a, b) => a - b)
    const r = await banco.como(TECNICO, 'select * from public.quadro_bornes_incompletos()')
    expect(r.fields.map((f) => f.name)).toEqual(['quadro_bornes_incompletos'])
    for (const uid of [TECNICO, PRODUCAO, ADMIN]) expect(await incompletos(uid)).toEqual(todos)

    await confirmar(fio.id)
    await mudar(contato.id, `situacao = 'em_conflito'`)
    expect(await incompletos(TECNICO)).toEqual([borne['AA 2'], borne['BB 2']])
    await mudar(contato.id, `situacao = 'arquivada'`)
    expect(await incompletos(TECNICO)).toEqual([])
  })

  it('ramos ocultos: borne com ramo confirmado e ramo oculto aparece uma vez só', async () => {
    await confirmar(fio.id)
    await criarLigacao('AA 1', 'BB 12')
    await criarLigacao('AA 1', 'AA 12')
    await mudar(contato.id, `situacao = 'arquivada'`)
    expect(await incompletos(TECNICO)).toEqual(
      [borne['AA 1'], borne['AA 12'], borne['BB 12']].sort((a, b) => a - b),
    )
  })

  it('ramos ocultos: vazio para cliente e recusado para visitante', async () => {
    for (const uid of [CLIENTE, PENDENTE, SUSPENSO]) expect(await incompletos(uid)).toEqual([])
    await expect(incompletos(null)).rejects.toThrow(/permission denied/)
  })

  it.each([
    [`update public.quadro_componentes set codigo = 'ZZ'`],
    [`update public.quadro_bornes set marcacao = '99'`],
    [`update public.quadro_bornes set componente_id = 1`],
    ['delete from public.quadro_componentes'],
    ['delete from public.quadro_bornes'],
    ['delete from public.quadro_ligacoes'],
    ['delete from public.quadro_textos'],
    ['delete from public.quadro_referencias'],
    ['delete from public.quadro_ligacao_notas'],
    ['delete from public.quadro_ligacao_versoes'],
    ['truncate public.quadro_ligacoes cascade'],
  ])('ninguém renomeia borne ou componente nem apaga linha (%s)', async (sql) => {
    await expect(banco.como(ADMIN, sql)).rejects.toThrow(/permission denied/)
  })

  it('administrador altera o que não muda o sentido das ligações', async () => {
    expect(await linhas(ADMIN, `update public.quadro_componentes set nome = nome, apelidos = '{apelido}' where id = ${aa} returning *`))
      .toHaveLength(1)
    expect(await linhas(ADMIN, `update public.quadro_bornes set lado = lado where id = ${borne['AA 1']} returning *`))
      .toHaveLength(1)
    expect(await linhas(ADMIN, 'update public.quadro_referencias set descricao = descricao returning *')).toHaveLength(1)
  })

  it('texto "o que faz" só chega ao técnico confirmado e cai ao ser editado', async () => {
    const t = await um(
      ADMIN,
      `insert into public.quadro_textos (componente_id, texto, situacao) values (${aa}, 'Faz algo', 'confirmada') returning *`,
    )
    expect(t).toMatchObject({ situacao: 'a_conferir', confirmada_por: null, confirmada_em: null })
    const ler = () => linhas(TECNICO, 'select texto from public.quadro_textos')
    expect(await ler()).toEqual([])

    const [c] = await mudarTexto(t.id, `situacao = 'confirmada'`)
    expect(c).toMatchObject({ confirmada_por: ADMIN, confirmada_por_nome: 'admin' })
    expect(c.confirmada_em).toBeTruthy()
    expect(await ler()).toEqual([{ texto: 'Faz algo' }])
    expect(await mudarTexto(t.id, 'texto = texto')).toMatchObject([{ situacao: 'confirmada' }])

    for (const set of [`texto = 'Faz outra coisa'`, `componente_id = null, borne_id = ${borne['AA 1']}`]) {
      await mudarTexto(t.id, `situacao = 'confirmada'`)
      const [r] = await mudarTexto(t.id, `${set}, situacao = 'confirmada'`)
      expect(r).toMatchObject({
        situacao: 'a_conferir', confirmada_por: null, confirmada_por_nome: null, confirmada_em: null,
      })
      expect(await ler()).toEqual([])
    }
  })

  it('texto tem exatamente um alvo e cada alvo um só texto', async () => {
    await expect(banco.como(ADMIN, `insert into public.quadro_textos (texto) values ('x')`))
      .rejects.toThrow(/check constraint/)
    await expect(
      banco.como(ADMIN, `insert into public.quadro_textos (componente_id, borne_id, texto) values (${aa}, ${borne['AA 1']}, 'x')`),
    ).rejects.toThrow(/check constraint/)
    await criarTexto('componente_id', aa)
    await criarTexto('borne_id', borne['AA 1'])
    await expect(criarTexto('componente_id', aa)).rejects.toThrow(/duplicate key/)
    await expect(criarTexto('borne_id', borne['AA 1'])).rejects.toThrow(/duplicate key/)
  })

  // O mesmo filtro que a tela de conferência manda (dados.ts, comoVisto): literal de array, "is null", número.
  it('confirmar com o filtro do que foi visto não grava se a linha mudou', async () => {
    await mudar(contato.id, `fechado_em = '{viagem,parado}', secao_mm2 = 1.50`)
    const visto = `fechado_em = '{"viagem","parado"}' and cor is null and secao_mm2 = '1.5'
      and comprimento_cm is null and situacao = 'a_conferir'`
    const confirmarVisto = () =>
      linhas(ADMIN, `update public.quadro_ligacoes set situacao = 'confirmada', observacao_confirmacao = '',
        foto_path = null where id = ${contato.id} and ${visto} returning situacao`)

    await mudar(contato.id, `cor = 'azul'`) // outra aba mudou a cor
    expect(await confirmarVisto()).toEqual([])
    await mudar(contato.id, 'cor = null')
    expect(await confirmarVisto()).toEqual([{ situacao: 'confirmada' }])
    expect(await confirmarVisto()).toEqual([]) // já não está "a conferir"
  })

  it('nota e histórico só o administrador lê', async () => {
    await confirmar(fio.id)
    await banco.como(
      ADMIN,
      `insert into public.quadro_ligacao_notas (ligacao_id, fonte) values (${fio.id}, 'fonte inventada')`,
    )
    expect(await linhas(ADMIN, `update public.quadro_ligacao_notas set nota = 'n' returning *`)).toHaveLength(1)
    expect(await linhas(ADMIN, 'select * from public.quadro_ligacao_versoes')).toHaveLength(1)
    for (const uid of [TECNICO, PRODUCAO]) {
      expect(await linhas(uid, 'select * from public.quadro_ligacao_notas')).toEqual([])
      expect(await linhas(uid, 'select * from public.quadro_ligacao_versoes')).toEqual([])
      expect(await linhas(uid, `update public.quadro_ligacao_notas set nota = 'x' returning *`)).toEqual([])
      await expect(
        banco.como(uid, `insert into public.quadro_ligacao_notas (ligacao_id, fonte) values (${contato.id}, 'x')`),
      ).rejects.toThrow(/row-level security/)
    }
    await expect(
      banco.como(ADMIN, `insert into public.quadro_ligacao_versoes (ligacao_id, versao, dados) values (${fio.id}, 7, '{}')`),
    ).rejects.toThrow(/permission denied/)
    await expect(banco.como(ADMIN, `update public.quadro_ligacao_versoes set dados = '{}'`))
      .rejects.toThrow(/permission denied/)
  })
})

describe('fotos da conferência', () => {
  const objetos = (uid: string | null) =>
    linhas(uid, `select name from storage.objects where bucket_id = 'quadro-fotos' order by name`)
  const enviar = (uid: string | null, nome: string, bucket = 'quadro-fotos') =>
    banco.como(uid, `insert into storage.objects (bucket_id, name) values ('${bucket}', '${nome}') returning name`)

  beforeEach(async () => {
    await banco.db.exec('delete from storage.objects')
  })

  it('fotos: só o administrador grava e lê, e o bucket é privado', async () => {
    const [bucket] = (await banco.db.query<Linha>(`select * from storage.buckets where id = 'quadro-fotos'`)).rows
    expect(bucket).toMatchObject({ public: false })

    await enviar(ADMIN, 'ligacoes/1/foto.jpg')
    expect(await objetos(ADMIN)).toEqual([{ name: 'ligacoes/1/foto.jpg' }])

    for (const uid of [TECNICO, PRODUCAO, CLIENTE, PENDENTE, null]) {
      expect(await objetos(uid)).toEqual([])
      await expect(enviar(uid, 'ligacoes/1/outra.jpg')).rejects.toThrow(/row-level security/)
    }
    expect(await objetos(ADMIN)).toEqual([{ name: 'ligacoes/1/foto.jpg' }])
  })

  it('fotos: ninguém troca nem apaga a prova, e o administrador não grava em outro bucket', async () => {
    await banco.db.exec(`insert into storage.buckets (id, name) values ('outro', 'outro') on conflict do nothing`)
    await enviar(ADMIN, 'ligacoes/1/foto.jpg')
    for (const uid of [ADMIN, TECNICO]) {
      expect(await linhas(uid, `update storage.objects set name = 'trocada.jpg' returning name`)).toEqual([])
      expect(await linhas(uid, 'delete from storage.objects returning name')).toEqual([])
    }
    await expect(enviar(ADMIN, 'x.jpg', 'outro')).rejects.toThrow(/row-level security/)
    expect(await objetos(ADMIN)).toEqual([{ name: 'ligacoes/1/foto.jpg' }])
  })
})
