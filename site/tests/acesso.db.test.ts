// Testa as regras de acesso num Postgres em memória (PGlite). Não toca no Supabase real.
import { beforeAll, describe, expect, it } from 'vitest'
import { criarBanco, type Banco } from './db'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const ANA = '00000000-0000-0000-0000-000000000001'
const BIA = '00000000-0000-0000-0000-000000000002'

let db: Banco['db']
let como: Banco['como']

beforeAll(async () => {
  const banco = await criarBanco()
  ;({ db, como } = banco)
  const { novo } = banco
  await novo(ADMIN, 'admin@exemplo.test', { full_name: 'Admin', requested_type: 'producao' })
  await db.exec(`update public.profiles set status = 'aprovado', role = 'admin' where id = '${ADMIN}'`)
  await novo(ANA, 'ana@exemplo.test', { full_name: 'Ana', requested_type: 'tecnico', status: 'aprovado', role: 'admin' })
  await novo(BIA, 'bia@exemplo.test', { requested_type: 'invalido' })
}, 60_000) // o PGlite pode demorar para iniciar em máquina carregada

describe('cadastro', () => {
  it('nasce pendente e sem perfil, mesmo que o pedido tente se aprovar', async () => {
    const r = await db.query(`select status, role, requested_type from public.profiles where id = '${ANA}'`)
    expect(r.rows[0]).toEqual({ status: 'pendente', role: null, requested_type: 'tecnico' })
  })

  it('dados inválidos não derrubam o cadastro', async () => {
    const r = await db.query(`select full_name, requested_type from public.profiles where id = '${BIA}'`)
    expect(r.rows[0]).toEqual({ full_name: 'bia', requested_type: 'cliente' })
  })
})

describe('leitura', () => {
  it('visitante não lê nada', async () => {
    await expect(como(null, 'select * from public.profiles')).rejects.toThrow(/permission denied/)
  })

  it('pendente lê só o próprio pedido', async () => {
    const r = await como<{ id: string }>(ANA, 'select id from public.profiles')
    expect(r.rows.map((l) => l.id)).toEqual([ANA])
  })

  it('administrador lê todos', async () => {
    const r = await como(ADMIN, 'select id from public.profiles')
    expect(r.rows).toHaveLength(3)
  })
})

describe('alteração', () => {
  it('pendente não consegue se aprovar', async () => {
    const r = await como(ANA, `update public.profiles set status = 'aprovado', role = 'admin' where id = '${ANA}' returning id`)
    expect(r.rows).toHaveLength(0)
  })

  it('ninguém insere ou apaga perfil pela API', async () => {
    await expect(como(ADMIN, `delete from public.profiles where id = '${BIA}'`)).rejects.toThrow(/permission denied/)
    await expect(
      como(ANA, `insert into public.profiles (id, email, full_name, requested_type) values ('${ANA}', 'x', 'x', 'cliente')`),
    ).rejects.toThrow(/permission denied/)
  })

  it('administrador aprova e o banco registra quem e quando', async () => {
    const r = await como<{ decided_by: string; decided_at: unknown }>(
      ADMIN,
      `update public.profiles set status = 'aprovado', role = 'cliente' where id = '${ANA}' returning decided_by, decided_at`,
    )
    expect(r.rows[0].decided_by).toBe(ADMIN)
    expect(r.rows[0].decided_at).toBeTruthy()
  })

  it('aprovado que não é administrador continua sem alterar ninguém', async () => {
    const r = await como(ANA, `update public.profiles set status = 'aprovado', role = 'admin' where id = '${BIA}' returning id`)
    expect(r.rows).toHaveLength(0)
  })

  it('não aprova sem definir o perfil', async () => {
    await expect(como(ADMIN, `update public.profiles set status = 'aprovado' where id = '${BIA}'`)).rejects.toThrow(
      /aprovado_exige_perfil/,
    )
  })

  it('administrador não altera o próprio acesso', async () => {
    const r = await como(ADMIN, `update public.profiles set status = 'suspenso' where id = '${ADMIN}' returning id`)
    expect(r.rows).toHaveLength(0)
  })

  it('administrador não altera outros dados do pedido', async () => {
    await expect(como(ADMIN, `update public.profiles set email = 'z@z' where id = '${BIA}'`)).rejects.toThrow(
      /permission denied/,
    )
  })

  it('administrador suspenso perde o poder', async () => {
    await db.exec(`update public.profiles set status = 'suspenso' where id = '${ADMIN}'`)
    const r = await como(ADMIN, 'select id from public.profiles')
    expect(r.rows).toHaveLength(1)
  })
})
