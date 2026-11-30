// Foto das peças: quem vê o quê. Dados inventados (o repositório é público).
import { beforeAll, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const TECNICO = '00000000-0000-0000-0000-000000000002'
const CLIENTE = '00000000-0000-0000-0000-000000000001'
let banco: Banco
let aa = 0, peca = 0, b1 = 0, deOutro = 0

type L = Record<string, any>
const linhas = async (uid: string | null, sql: string) => (await banco.como<L>(uid, sql)).rows
const contar = async (uid: string) => [
  (await linhas(uid, 'select id from public.quadro_pecas')).length,
  (await linhas(uid, 'select borne_id from public.quadro_pontos')).length,
  (await linhas(uid, "select name from storage.objects where bucket_id = 'quadro-pecas'")).length,
]
const publicada = async () =>
  (await linhas(ADMIN, `select publicada from public.quadro_pecas where id = ${peca}`))[0].publicada
const publicar = () => linhas(ADMIN, `update public.quadro_pecas set publicada = true where id = ${peca}`)

beforeAll(async () => {
  banco = await criarBanco()
  for (const [id, role] of [[ADMIN, 'admin'], [TECNICO, 'tecnico'], [CLIENTE, 'cliente']]) {
    await banco.novo(id, `${role}@exemplo.test`, { full_name: role })
    await banco.db.exec(`update public.profiles set status = 'aprovado', role = '${role}' where id = '${id}'`)
  }
  const comp = async (c: string) =>
    (await linhas(ADMIN, `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis)
      values ('${c}','x','conector','{1}') returning id`))[0].id
  const borne = async (c: number) =>
    (await linhas(ADMIN, `insert into public.quadro_bornes (componente_id, marcacao, par, lado, rotulo)
      values (${c},'1',0,0,'R1') returning id`))[0].id
  aa = await comp('AA')
  b1 = await borne(aa)
  deOutro = await borne(await comp('BB'))
  peca = (await linhas(ADMIN, `insert into public.quadro_pecas (componente_id, arquivo, largura, altura)
    values (${aa}, 'aa/1.jpg', 10, 10) returning id`))[0].id
  await linhas(ADMIN, `insert into storage.objects (bucket_id, name) values ('quadro-pecas', 'aa/1.jpg')`)
  await linhas(ADMIN, `insert into public.quadro_pontos (peca_id, borne_id, x, y) values (${peca}, ${b1}, 0.5, 0.5)`)
})

describe('fotos das peças', () => {
  it('antes de publicar, só o administrador vê foto, pontos e arquivo', async () => {
    expect(await contar(ADMIN)).toEqual([1, 1, 1])
    expect(await contar(TECNICO)).toEqual([0, 0, 0])
  })

  it('publicada: técnico vê; cliente não; visitante é recusado', async () => {
    await publicar()
    expect(await contar(TECNICO)).toEqual([1, 1, 1])
    expect(await contar(CLIENTE)).toEqual([0, 0, 0])
    await expect(banco.como(null, 'select * from public.quadro_pecas')).rejects.toThrow(/permission denied/)
  })

  it('técnico não move ponto nem envia arquivo', async () => {
    expect(await linhas(TECNICO, `update public.quadro_pontos set x = 0.1 returning x`)).toEqual([])
    await expect(linhas(TECNICO, `insert into storage.objects (bucket_id, name) values ('quadro-pecas','x.jpg')`))
      .rejects.toThrow(/row-level security/)
  })

  it('mover um ponto tira a foto do ar', async () => {
    await publicar()
    await linhas(ADMIN, `update public.quadro_pontos set x = 0.2 where borne_id = ${b1}`)
    expect(await publicada()).toBe(false)
    expect(await contar(TECNICO)).toEqual([0, 0, 0])
  })

  it('ponto com borne de outro componente é recusado', async () => {
    await expect(linhas(ADMIN, `insert into public.quadro_pontos (peca_id, borne_id, x, y)
      values (${peca}, ${deOutro}, 0.1, 0.1)`)).rejects.toThrow(/não é do componente/)
  })

  it('trocar a foto apaga os pontos e despublica, mesmo pedindo publicada junto', async () => {
    await publicar()
    await linhas(ADMIN, `update public.quadro_pecas set arquivo = 'aa/2.jpg', publicada = true where id = ${peca}`)
    expect(await publicada()).toBe(false)
    expect((await contar(ADMIN))[1]).toBe(0)
  })

  it('ninguém renomeia o rótulo do borne', async () => {
    await expect(linhas(ADMIN, `update public.quadro_bornes set rotulo = 'z'`)).rejects.toThrow(/permission denied/)
  })

  it('a foto de conferência continua só do administrador', async () => {
    await linhas(ADMIN, `insert into storage.objects (bucket_id, name) values ('quadro-fotos','p.jpg')`)
    expect(await linhas(TECNICO, `select name from storage.objects where bucket_id = 'quadro-fotos'`)).toEqual([])
  })
})
