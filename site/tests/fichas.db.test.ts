// Regras das fichas. Os textos são inventados: conteúdo real não entra no repositório.
import { beforeAll, beforeEach, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const CLIENTE = '00000000-0000-0000-0000-000000000001'
const TECNICO = '00000000-0000-0000-0000-000000000002'
const PENDENTE = '00000000-0000-0000-0000-000000000003'
const SUSPENSO = '00000000-0000-0000-0000-000000000004'

let banco: Banco

beforeAll(async () => {
  banco = await criarBanco()
  const pessoas: [string, string, string | null, string | null][] = [
    [ADMIN, 'admin', 'aprovado', 'admin'],
    [CLIENTE, 'cliente', 'aprovado', 'cliente'],
    [TECNICO, 'tecnico', 'aprovado', 'tecnico'],
    [PENDENTE, 'pendente', null, null],
    [SUSPENSO, 'suspenso', 'suspenso', 'tecnico'],
  ]
  for (const [id, nome, status, role] of pessoas) {
    await banco.novo(id, `${nome}@exemplo.test`, { full_name: nome })
    if (status) await banco.db.exec(`update public.profiles set status = '${status}', role = '${role}' where id = '${id}'`)
  }
})

beforeEach(async () => {
  await banco.db.exec('delete from public.fichas')
})

type Linha = Record<string, unknown> & { id: number }

/** Cria como administrador e devolve a linha. */
async function criar(campos: { codigo?: string; publico?: string; equipamento?: string } = {}) {
  const { codigo = 'Err90', publico = 'todos', equipamento = 'Equipamento Teste' } = campos
  const r = await banco.como<Linha>(
    ADMIN,
    `insert into public.fichas (equipamento, codigo, titulo, resposta, publico)
     values ('${equipamento}', '${codigo}', 'Título de teste', 'Resposta de teste', '${publico}') returning *`,
  )
  return r.rows[0]
}

const mudar = (id: number, set: string, uid = ADMIN) =>
  banco.como<Linha>(uid, `update public.fichas set ${set} where id = ${id} returning *`)

const aprovar = (id: number) => mudar(id, `status = 'aprovada'`)

const ids = async (uid: string) =>
  (await banco.como<Linha>(uid, 'select id from public.fichas order by id')).rows.map((l) => l.id)

describe('fichas', () => {
  it('ficha nova nasce rascunho mesmo se o pedido disser aprovada', async () => {
    const r = await banco.como<Linha>(
      ADMIN,
      `insert into public.fichas (equipamento, titulo, resposta, status) values ('E', 'T', 'R', 'aprovada') returning *`,
    )
    expect(r.rows[0]).toMatchObject({ status: 'rascunho', approved_by: null, approved_at: null, versao: 0 })
  })

  it('cliente só lê ficha aprovada para todos', async () => {
    const aberta = await criar()
    const interna = await criar({ codigo: 'Err91', publico: 'interno' })
    await criar({ codigo: 'Err92' })
    await aprovar(aberta.id)
    await aprovar(interna.id)
    expect(await ids(CLIENTE)).toEqual([aberta.id])
  })

  it('técnico lê também a aprovada interna, mas não rascunho nem arquivada', async () => {
    const aberta = await criar()
    const interna = await criar({ codigo: 'Err91', publico: 'interno' })
    await criar({ codigo: 'Err92' })
    const velha = await criar({ codigo: 'Err93' })
    for (const f of [aberta, interna, velha]) await aprovar(f.id)
    await mudar(velha.id, `status = 'arquivada'`)
    expect(await ids(TECNICO)).toEqual([aberta.id, interna.id])
  })

  it('pendente, suspenso e visitante não leem fichas', async () => {
    const f = await criar()
    await aprovar(f.id)
    expect(await ids(PENDENTE)).toEqual([])
    expect(await ids(SUSPENSO)).toEqual([])
    await expect(banco.como(null, 'select * from public.fichas')).rejects.toThrow(/permission denied/)
  })

  it('só administrador cria e altera', async () => {
    const f = await criar()
    await aprovar(f.id)
    await expect(
      banco.como(CLIENTE, `insert into public.fichas (equipamento, titulo, resposta) values ('E', 'T', 'R')`),
    ).rejects.toThrow(/row-level security/)
    expect((await mudar(f.id, `resposta = 'trocada'`, TECNICO)).rows).toHaveLength(0)
  })

  it('ninguém apaga', async () => {
    const f = await criar()
    await expect(banco.como(ADMIN, `delete from public.fichas where id = ${f.id}`)).rejects.toThrow(/permission denied/)
  })

  it('aprovar registra quem, quando, versão 1 e grava o histórico', async () => {
    const f = await criar()
    const a = (await aprovar(f.id)).rows[0]
    expect(a).toMatchObject({ status: 'aprovada', approved_by: ADMIN, versao: 1 })
    expect(a.approved_at).toBeTruthy()
    const h = await banco.como(ADMIN, 'select ficha_id, versao, resposta, approved_by from public.ficha_versoes')
    expect(h.rows).toEqual([{ ficha_id: f.id, versao: 1, resposta: 'Resposta de teste', approved_by: ADMIN }])
  })

  it.each([
    [`resposta = 'Resposta nova'`],
    [`publico = 'interno'`],
    [`resposta = 'Resposta nova', status = 'aprovada'`],
  ])('editar aprovada (%s) devolve a rascunho e preserva a versão 1', async (set) => {
    const f = await criar()
    await aprovar(f.id)
    const r = (await mudar(f.id, set)).rows[0]
    expect(r).toMatchObject({ status: 'rascunho', approved_by: null, approved_at: null, versao: 1 })
    expect(await ids(CLIENTE)).toEqual([])
    const h = await banco.como(ADMIN, 'select versao, resposta, publico from public.ficha_versoes')
    expect(h.rows).toEqual([{ versao: 1, resposta: 'Resposta de teste', publico: 'todos' }])
  })

  it('salvar sem mudar o conteúdo mantém a ficha no ar', async () => {
    const f = await criar()
    await aprovar(f.id)
    expect((await mudar(f.id, `resposta = 'Resposta de teste'`)).rows[0]).toMatchObject({ status: 'aprovada', versao: 1 })
  })

  it.each([[`approved_by = '${CLIENTE}'`], [`versao = 9`]])('ninguém forja %s', async (set) => {
    const f = await criar()
    await expect(mudar(f.id, set)).rejects.toThrow(/permission denied/)
  })

  it('origem e histórico só para administrador', async () => {
    const f = await criar()
    await aprovar(f.id)
    await banco.como(ADMIN, `insert into public.ficha_origens (ficha_id, arquivo, pagina) values (${f.id}, 'teste.pdf', 3)`)
    expect((await banco.como(ADMIN, 'select * from public.ficha_origens')).rows).toHaveLength(1)
    expect((await banco.como(TECNICO, 'select * from public.ficha_origens')).rows).toHaveLength(0)
    expect((await banco.como(TECNICO, 'select * from public.ficha_versoes')).rows).toHaveLength(0)
    await expect(
      banco.como(TECNICO, `insert into public.ficha_origens (ficha_id, arquivo) values (${f.id}, 'x')`),
    ).rejects.toThrow(/row-level security/)
    await expect(
      banco.como(
        ADMIN,
        `insert into public.ficha_versoes (ficha_id, versao, equipamento, titulo, termos, resposta, publico)
         values (${f.id}, 7, 'E', 'T', '', 'R', 'todos')`,
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it.each([
    [`'Equipamento Teste '`, `'Err90'`],
    [`'Equipamento Teste'`, `' Err90'`],
    [`'Equipamento Teste'`, `''`],
  ])('recusa espaço sobrando ou código vazio (%s, %s)', async (equipamento, codigo) => {
    await expect(
      banco.como(
        ADMIN,
        `insert into public.fichas (equipamento, codigo, titulo, resposta) values (${equipamento}, ${codigo}, 'T', 'R')`,
      ),
    ).rejects.toThrow(/check constraint/)
  })

  it('não há duas fichas ativas com o mesmo equipamento e código; arquivada não conta', async () => {
    const f = await criar()
    await expect(criar()).rejects.toThrow(/duplicate key/)
    await criar({ equipamento: 'Outro Equipamento' })
    await mudar(f.id, `status = 'arquivada'`)
    await expect(criar()).resolves.toBeTruthy()
  })
})
