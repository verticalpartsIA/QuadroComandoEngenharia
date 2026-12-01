// Recortes do desenho: quem vê o quê e quando podem ir ao ar. Dados inventados (o repositório é público).
import { beforeAll, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const TECNICO = '00000000-0000-0000-0000-000000000002'
const CLIENTE = '00000000-0000-0000-0000-000000000001'
let banco: Banco
let seq = 0

type L = Record<string, any>
const linhas = async (uid: string | null, sql: string) => (await banco.como<L>(uid, sql)).rows

const novoBorne = async (componente: number, marcacao: number) =>
  (await linhas(ADMIN, `insert into public.quadro_bornes (componente_id, marcacao, par, lado)
    values (${componente}, '${marcacao}', ${marcacao}, 0) returning id`))[0].id as number

/** Componente inventado, com a quantidade pedida de bornes. */
async function novoComponente(prefixo: string, quantos: number) {
  const id = (await linhas(ADMIN, `insert into public.quadro_componentes (codigo, nome, tipo_desenho, niveis)
    values ('${prefixo}-${++seq}', 'x', 'conector', '{1}') returning id`))[0].id as number
  const bornes: number[] = []
  for (let i = 1; i <= quantos; i++) bornes.push(await novoBorne(id, i))
  return { id, bornes }
}

async function criarRecorte() {
  const arquivo = `recortes/${++seq}.png`
  const id = (await linhas(ADMIN, `insert into public.quadro_recortes (nivel, titulo, folha, arquivo, largura, altura)
    values (1, 'Recorte inventado', '1', '${arquivo}', 10, 10) returning id`))[0].id as number
  await linhas(ADMIN, `insert into storage.objects (bucket_id, name) values ('quadro-pecas', '${arquivo}')`)
  return { id, arquivo }
}
const incluir = (recorte: number, componente: number) =>
  linhas(ADMIN, `insert into public.quadro_recorte_componentes (recorte_id, componente_id)
    values (${recorte}, ${componente})`)
const marcar = (recorte: number, borne: number) =>
  linhas(ADMIN, `insert into public.quadro_recorte_pontos (recorte_id, borne_id, x, y)
    values (${recorte}, ${borne}, 0.5, 0.5)`)

/** Recorte pronto para publicar: um componente com dois bornes, os dois com ponto. */
async function recortePronto() {
  const recorte = await criarRecorte()
  const comp = await novoComponente('AA', 2)
  await incluir(recorte.id, comp.id)
  for (const b of comp.bornes) await marcar(recorte.id, b)
  return { ...recorte, comp }
}

const publicar = (recorte: number) =>
  linhas(ADMIN, `update public.quadro_recortes set publicado = true where id = ${recorte}`)
const publicado = async (recorte: number) =>
  (await linhas(ADMIN, `select publicado from public.quadro_recortes where id = ${recorte}`))[0].publicado
const pontosDe = async (recorte: number) =>
  (await linhas(ADMIN, `select borne_id from public.quadro_recorte_pontos where recorte_id = ${recorte}
    order by borne_id`)).map((p) => p.borne_id)
const arquivosVistos = async (uid: string, arquivo: string) =>
  (await linhas(uid, `select name from storage.objects where bucket_id = 'quadro-pecas' and name = '${arquivo}'`)).length
/** [recorte, componentes, pontos, arquivo] que a pessoa enxerga. */
const contar = async (uid: string, r: { id: number; arquivo: string }) => [
  (await linhas(uid, `select id from public.quadro_recortes where id = ${r.id}`)).length,
  (await linhas(uid, `select id from public.quadro_recorte_componentes where recorte_id = ${r.id}`)).length,
  (await linhas(uid, `select id from public.quadro_recorte_pontos where recorte_id = ${r.id}`)).length,
  await arquivosVistos(uid, r.arquivo),
]

type Pronto = Awaited<ReturnType<typeof recortePronto>>
let base: Pronto

beforeAll(async () => {
  banco = await criarBanco()
  for (const [id, role] of [[ADMIN, 'admin'], [TECNICO, 'tecnico'], [CLIENTE, 'cliente']]) {
    await banco.novo(id, `${role}@exemplo.test`, { full_name: role })
    await banco.db.exec(`update public.profiles set status = 'aprovado', role = '${role}' where id = '${id}'`)
  }
  base = await recortePronto()
})

describe('recortes do desenho', () => {
  it('não publicado: só o admin vê recorte, componentes, pontos e arquivo', async () => {
    expect(await contar(ADMIN, base)).toEqual([1, 1, 2, 1])
    expect(await contar(TECNICO, base)).toEqual([0, 0, 0, 0])
    expect(await contar(CLIENTE, base)).toEqual([0, 0, 0, 0])
  })

  it('publicado: técnico vê; cliente não; visitante recusado', async () => {
    await publicar(base.id)
    expect(await contar(TECNICO, base)).toEqual([1, 1, 2, 1])
    expect(await contar(CLIENTE, base)).toEqual([0, 0, 0, 0])
    for (const tabela of ['quadro_recortes', 'quadro_recorte_componentes', 'quadro_recorte_pontos']) {
      await expect(banco.como(null, `select * from public.${tabela}`)).rejects.toThrow(/permission denied/)
    }
    expect((await linhas(null, `select name from storage.objects where bucket_id = 'quadro-pecas'`))).toEqual([])
  })

  it('técnico não cria, não altera, não apaga', async () => {
    const outro = await novoComponente('BB', 1)
    expect(await linhas(TECNICO, `update public.quadro_recortes set publicado = false returning id`)).toEqual([])
    expect(await linhas(TECNICO, `update public.quadro_recorte_pontos set x = 0.1 returning id`)).toEqual([])
    expect(await linhas(TECNICO, `delete from public.quadro_recorte_componentes returning id`)).toEqual([])
    for (const sql of [
      `insert into public.quadro_recortes (nivel, titulo, folha, arquivo, largura, altura)
        values (1, 't', '1', 'recortes/t.png', 1, 1)`,
      `insert into public.quadro_recorte_componentes (recorte_id, componente_id) values (${base.id}, ${outro.id})`,
      `insert into public.quadro_recorte_pontos (recorte_id, borne_id, x, y)
        values (${base.id}, ${outro.bornes[0]}, 0.1, 0.1)`,
      `insert into storage.objects (bucket_id, name) values ('quadro-pecas', 'recortes/t.png')`,
    ]) {
      await expect(linhas(TECNICO, sql)).rejects.toThrow(/row-level security/)
    }
    // sem grant de delete: nem chega ao RLS
    for (const tabela of ['quadro_recortes', 'quadro_recorte_pontos']) {
      await expect(linhas(TECNICO, `delete from public.${tabela}`)).rejects.toThrow(/permission denied/)
    }
    expect(await publicado(base.id)).toBe(true)
    expect(await contar(ADMIN, base)).toEqual([1, 1, 2, 1])
  })

  it('publicar sem ponto em algum borne dos componentes é recusado pelo banco', async () => {
    const r = await criarRecorte()
    const aa = await novoComponente('AA', 2)
    const bb = await novoComponente('BB', 1)
    await incluir(r.id, aa.id)
    await incluir(r.id, bb.id)
    for (const b of aa.bornes) await marcar(r.id, b)
    await expect(publicar(r.id)).rejects.toThrow(/falta ponto/)
    expect(await publicado(r.id)).toBe(false)
    await marcar(r.id, bb.bornes[0])
    await publicar(r.id)
    expect(await publicado(r.id)).toBe(true)
  })

  it('publicar sem componente, ou com componentes sem borne, é recusado', async () => {
    const r = await criarRecorte()
    await expect(publicar(r.id)).rejects.toThrow(/falta ponto/)
    await incluir(r.id, (await novoComponente('AA', 0)).id)
    await expect(publicar(r.id)).rejects.toThrow(/falta ponto/)
    expect(await publicado(r.id)).toBe(false)
  })

  it('inserir já publicado grava como não publicado', async () => {
    const inserir = `insert into public.quadro_recortes (nivel, titulo, folha, arquivo, largura, altura, publicado)
      values (1, 't', '1', 'recortes/p.png', 1, 1, true) returning publicado`
    // o administrador nem tem a coluna no grant de insert
    await expect(linhas(ADMIN, inserir)).rejects.toThrow(/permission denied/)
    // o dono do banco passa pelo grant: quem segura é o gatilho
    expect((await banco.db.query<L>(inserir)).rows[0].publicado).toBe(false)
  })

  it('ponto de borne fora dos componentes do recorte é recusado', async () => {
    const r = await recortePronto()
    const fora = await novoComponente('BB', 1)
    await expect(marcar(r.id, fora.bornes[0])).rejects.toThrow(/não é de um componente/)
    await expect(linhas(ADMIN, `update public.quadro_recorte_pontos set borne_id = ${fora.bornes[0]}
      where recorte_id = ${r.id} and borne_id = ${r.comp.bornes[0]}`)).rejects.toThrow(/não é de um componente/)
    expect(await pontosDe(r.id)).toEqual(r.comp.bornes)
  })

  it('mover ponto tira do ar', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await linhas(ADMIN, `update public.quadro_recorte_pontos set x = 0.2
      where recorte_id = ${r.id} and borne_id = ${r.comp.bornes[0]}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await contar(TECNICO, r)).toEqual([0, 0, 0, 0])
  })

  it('levar um ponto para outro recorte tira os dois do ar', async () => {
    const origem = await recortePronto()
    const destino = await recortePronto()
    await incluir(destino.id, origem.comp.id)
    for (const b of origem.comp.bornes.slice(1)) await marcar(destino.id, b)
    await publicar(origem.id)
    await linhas(ADMIN, `update public.quadro_recorte_pontos set recorte_id = ${destino.id}
      where recorte_id = ${origem.id} and borne_id = ${origem.comp.bornes[0]}`)
    expect(await publicado(origem.id)).toBe(false)
    expect(await publicado(destino.id)).toBe(false)
  })

  it('incluir componente tira do ar', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await incluir(r.id, (await novoComponente('BB', 1)).id)
    expect(await publicado(r.id)).toBe(false)
  })

  it('retirar componente tira do ar e apaga só os pontos dele', async () => {
    const r = await recortePronto()
    const bb = await novoComponente('BB', 1)
    await incluir(r.id, bb.id)
    await marcar(r.id, bb.bornes[0])
    // o mesmo componente em outro recorte não pode ser afetado
    const vizinho = await criarRecorte()
    await incluir(vizinho.id, bb.id)
    await marcar(vizinho.id, bb.bornes[0])
    await publicar(r.id)
    await publicar(vizinho.id)
    await linhas(ADMIN, `delete from public.quadro_recorte_componentes
      where recorte_id = ${r.id} and componente_id = ${bb.id}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await pontosDe(r.id)).toEqual(r.comp.bornes)
    expect(await publicado(vizinho.id)).toBe(true)
    expect(await pontosDe(vizinho.id)).toEqual(bb.bornes)
  })

  it('trocar a imagem apaga os pontos e despublica, mesmo pedindo publicado junto', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await linhas(ADMIN, `update public.quadro_recortes set arquivo = 'recortes/nova.png', publicado = true
      where id = ${r.id}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await pontosDe(r.id)).toEqual([])
  })

  it('mudar só o tamanho da imagem, partindo de não publicado, também apaga os pontos', async () => {
    const r = await recortePronto()
    await linhas(ADMIN, `update public.quadro_recortes set largura = 20, publicado = true where id = ${r.id}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await pontosDe(r.id)).toEqual([])
  })

  it('borne novo num componente do recorte tira do ar', async () => {
    const r = await recortePronto()
    const alheio = await recortePronto()
    await publicar(r.id)
    await publicar(alheio.id)
    await novoBorne(r.comp.id, 3)
    expect(await publicado(r.id)).toBe(false)
    expect(await publicado(alheio.id)).toBe(true)
    await expect(publicar(r.id)).rejects.toThrow(/falta ponto/)
  })

  it('ponto apagado direto pelo dono do banco tira o recorte do ar', async () => {
    const r = await recortePronto()
    const alheio = await recortePronto()
    await publicar(r.id)
    await publicar(alheio.id)
    await banco.db.exec(`delete from public.quadro_recorte_pontos
      where recorte_id = ${r.id} and borne_id = ${r.comp.bornes[0]}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await publicado(alheio.id)).toBe(true)
    // apagar o recorte inteiro leva componentes e pontos em cascata, sem erro dos gatilhos
    await banco.db.exec(`delete from public.quadro_recortes where id = ${alheio.id}`)
    expect(await pontosDe(alheio.id)).toEqual([])
  })

  it('tirar do ar mantém os pontos', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await linhas(ADMIN, `update public.quadro_recortes set publicado = false where id = ${r.id}`)
    expect(await publicado(r.id)).toBe(false)
    expect(await pontosDe(r.id)).toEqual(r.comp.bornes)
    expect(await contar(TECNICO, r)).toEqual([0, 0, 0, 0])
  })

  it('o mesmo borne pode ter ponto em dois recortes, um em cada', async () => {
    const r = await recortePronto()
    const segundo = await criarRecorte()
    await incluir(segundo.id, r.comp.id)
    await marcar(segundo.id, r.comp.bornes[0])
    expect(await pontosDe(segundo.id)).toEqual([r.comp.bornes[0]])
    await expect(marcar(segundo.id, r.comp.bornes[0])).rejects.toThrow(/duplicate key/)
  })

  it('arquivo de recorte não publicado não é lido pelo técnico, mesmo com foto de peça publicada no bucket', async () => {
    const r = await recortePronto()
    const aa = await novoComponente('AA', 1)
    const peca = (await linhas(ADMIN, `insert into public.quadro_pecas (componente_id, arquivo, largura, altura)
      values (${aa.id}, 'aa/1.jpg', 10, 10) returning id`))[0].id
    await linhas(ADMIN, `insert into storage.objects (bucket_id, name) values ('quadro-pecas', 'aa/1.jpg')`)
    await linhas(ADMIN, `update public.quadro_pecas set publicada = true where id = ${peca}`)
    expect(await arquivosVistos(TECNICO, 'aa/1.jpg')).toBe(1)
    expect(await arquivosVistos(TECNICO, r.arquivo)).toBe(0)
  })

  it('a política dos recortes não abre outro bucket, mesmo com o mesmo nome de arquivo', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await linhas(ADMIN, `insert into storage.objects (bucket_id, name) values ('quadro-fotos', '${r.arquivo}')`)
    expect(await linhas(TECNICO, `select bucket_id from storage.objects where name = '${r.arquivo}'`))
      .toEqual([{ bucket_id: 'quadro-pecas' }])
  })

  it('título, folha e arquivo vazios, tamanho zero e nível fora de 1 a 15 são recusados', async () => {
    for (const valores of [
      `(0, 't', '1', 'recortes/a', 1, 1)`, `(16, 't', '1', 'recortes/a', 1, 1)`, `(1, ' ', '1', 'recortes/a', 1, 1)`,
      `(1, 't', '', 'recortes/a', 1, 1)`, `(1, 't', '1', '', 1, 1)`, `(1, 't', '1', 'recortes/a', 0, 1)`,
      `(1, 't', '1', 'recortes/a', 1, 0)`,
    ]) {
      await expect(linhas(ADMIN, `insert into public.quadro_recortes
        (nivel, titulo, folha, arquivo, largura, altura) values ${valores}`)).rejects.toThrow(/check constraint/)
    }
  })

  // a política de leitura vale pelo nome do arquivo: sem isto, publicar um recorte abriria a foto de uma peça
  it('arquivo fora da pasta dos recortes (foto de peça) é recusado', async () => {
    const r = await recortePronto()
    await expect(linhas(ADMIN, `insert into public.quadro_recortes (nivel, titulo, folha, arquivo, largura, altura)
      values (1, 't', '1', 'componentes/1/aa.png', 10, 10)`)).rejects.toThrow(/check constraint/)
    await expect(linhas(ADMIN, `update public.quadro_recortes set arquivo = 'componentes/1/aa.png'
      where id = ${r.id}`)).rejects.toThrow(/check constraint/)
    expect(await pontosDe(r.id)).toEqual(r.comp.bornes)
  })

  it('dois recortes não usam o mesmo arquivo', async () => {
    const r = await recortePronto()
    const outro = await recortePronto()
    await expect(linhas(ADMIN, `insert into public.quadro_recortes (nivel, titulo, folha, arquivo, largura, altura)
      values (1, 't', '1', '${r.arquivo}', 10, 10)`)).rejects.toThrow(/duplicate key/)
    await expect(linhas(ADMIN, `update public.quadro_recortes set arquivo = '${r.arquivo}'
      where id = ${outro.id}`)).rejects.toThrow(/duplicate key/)
    expect(await pontosDe(outro.id)).toEqual(outro.comp.bornes)
  })

  it('borne levado a outro componente pelo dono do banco tira do ar os recortes dos dois', async () => {
    const origem = await recortePronto()
    const bb = await novoComponente('BB', 0)
    const destino = await criarRecorte()
    const cc = await novoComponente('BB', 0)
    await incluir(destino.id, bb.id)
    await incluir(destino.id, cc.id)
    // o destino precisa de um borne próprio para ir ao ar antes da mudança
    const proprio = await novoBorne(cc.id, 1)
    await marcar(destino.id, proprio)
    const ambos = await criarRecorte()
    await incluir(ambos.id, origem.comp.id)
    await incluir(ambos.id, bb.id)
    for (const b of origem.comp.bornes) await marcar(ambos.id, b)
    const alheio = await recortePronto()
    for (const r of [origem, destino, ambos, alheio]) await publicar(r.id)

    const [levado, fica] = origem.comp.bornes
    await banco.db.exec(`update public.quadro_bornes set componente_id = ${bb.id}, marcacao = '9', par = 9
      where id = ${levado}`)

    expect(await publicado(origem.id)).toBe(false)
    expect(await publicado(destino.id)).toBe(false)
    expect(await publicado(ambos.id)).toBe(false)
    expect(await publicado(alheio.id)).toBe(true)
    // o ponto sai de onde o componente novo não aparece e fica onde aparece
    expect(await pontosDe(origem.id)).toEqual([fica])
    expect(await pontosDe(ambos.id)).toEqual(origem.comp.bornes)
    expect(await pontosDe(destino.id)).toEqual([proprio])
    expect(await pontosDe(alheio.id)).toEqual(alheio.comp.bornes)
    await expect(publicar(destino.id)).rejects.toThrow(/falta ponto/)
  })

  it('alterar o borne sem mudar de componente não tira o recorte do ar', async () => {
    const r = await recortePronto()
    await publicar(r.id)
    await banco.db.exec(`update public.quadro_bornes set componente_id = componente_id, par = 7
      where id = ${r.comp.bornes[0]}`)
    expect(await publicado(r.id)).toBe(true)
    expect(await pontosDe(r.id)).toEqual(r.comp.bornes)
  })

  it('trocar componente ou recorte numa linha da lista é recusado, até para o dono do banco', async () => {
    const r = await recortePronto()
    const outro = await criarRecorte()
    const bb = await novoComponente('BB', 1)
    await publicar(r.id)
    for (const mudanca of [`componente_id = ${bb.id}`, `recorte_id = ${outro.id}`]) {
      await expect(banco.db.exec(`update public.quadro_recorte_componentes set ${mudanca}
        where recorte_id = ${r.id}`)).rejects.toThrow(/retire e inclua de novo/)
    }
    expect(await publicado(r.id)).toBe(true)
    expect(await contar(ADMIN, r)).toEqual([1, 1, 2, 1])
  })

  it('conta não aprovada não vê nada de um recorte publicado, nem com perfil de técnico', async () => {
    const PENDENTE = '00000000-0000-0000-0000-000000000003'
    await banco.novo(PENDENTE, 'pendente@exemplo.test', { full_name: 'pendente' })
    const r = await recortePronto()
    await publicar(r.id)
    expect(await contar(TECNICO, r)).toEqual([1, 1, 2, 1])
    expect(await contar(PENDENTE, r)).toEqual([0, 0, 0, 0])
    // só falta a aprovação
    await banco.db.exec(`update public.profiles set role = 'tecnico' where id = '${PENDENTE}'`)
    expect((await banco.db.query<L>(`select status from public.profiles where id = '${PENDENTE}'`)).rows[0].status)
      .toBe('pendente')
    expect(await contar(PENDENTE, r)).toEqual([0, 0, 0, 0])
  })
})
