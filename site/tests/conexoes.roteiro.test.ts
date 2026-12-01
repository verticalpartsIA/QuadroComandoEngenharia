// O roteiro do pedido pelo chat (docs/conexoes-pedido-ia.md), executado como está escrito, com dados inventados.
// Prova que texto hostil numa observação vai para o histórico igual e nada dele é executado.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from './vitest-minimo.ts'
import { criarBanco, type Banco } from './db.ts'
import { gerarSql } from '../tools/carga-conexoes.ts'

const ROTEIRO = readFileSync(new URL('../../docs/conexoes-pedido-ia.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n')

/** O bloco SQL do roteiro marcado com "-- roteiro: <nome>". */
const bloco = (nome: string): string => {
  const achado = new RegExp('```sql\\n-- roteiro: ' + nome + '\\n([\\s\\S]*?)```').exec(ROTEIRO)
  if (!achado) throw new Error(`bloco "${nome}" não está no roteiro`)
  return achado[1]
}

/** Troca marcas por valores sem que "$" no valor seja interpretado. */
const trocar = (sql: string, trocas: Record<string, string>) =>
  Object.entries(trocas).reduce((s, [de, para]) => s.replaceAll(de, () => para), sql)

const HOSTIL = [
  `fecha $mudancas$ aqui $m8f3a2$ e $$ também`,
  `'; drop table public.canario; --`,
  `"); drop table public.canario; select ('`,
  `aspas 'simples' e "duplas", barra \\ e \\' e \\n literal, E'x'`,
  `segunda linha\r\nterceira\tcom tab`,
].join('\n')

const linha = (tag: string, extra: object = {}) => ({
  tag, rede: 'R1', orig: 'AA', borne_orig: '1', term_orig: 'Tubular', dest: 'BB', borne_dest: '2',
  term_dest: 'Tubular', cor: 'PT', mm2: 0.75, corte: '40', obs_manual: '', perigo: false, alerta: false, ...extra,
})

let banco: Banco
const q = async (sql: string) => (await banco.db.query<Record<string, any>>(sql)).rows

describe('roteiro do pedido pelo chat', () => {
  beforeAll(async () => {
    banco = await criarBanco()
    await banco.db.exec(gerarSql({
      modelo: { nome: 'modelo AA' },
      blocos: [{ numero: 1, linhas: [linha('#AA1'), linha('#AA2'), linha('#AA3', { borne_orig: '3', borne_dest: '4', corte: '20' })] }],
    }))
    await banco.db.exec(`create table public.canario (n int); insert into public.canario values (1);
      insert into public.conexoes_obras (nome) values ('Obra AA'), ('Obra BB');`)
  })

  it('observação hostil: a chamada montada pelo roteiro grava o texto igual e não executa nada dele', async () => {
    const [obra] = await q(trocar(bloco('ler-obra'), {}))
    expect(obra.nome).toBe('Obra AA')
    await banco.db.query(
      `update public.conexoes_obra_linhas set obs = $1 where obra_id = $2 and tag = '#AA1'`, [HOSTIL, obra.id])

    const lidas = await q(trocar(bloco('ler-linhas'), { '123': String(obra.id) }))
    expect(lidas.map((l) => l.tag)).toEqual(['#AA1'])
    expect(lidas[0].obs).toBe(HOSTIL)

    const chamada = trocar(bloco('aplicar-modelo'), {
      '123': String(obra.id), '«tag_sql»': lidas[0].tag_sql, '«antes_sql»': lidas[0].antes_sql, '«motivo_sql»': lidas[0].obs_sql,
    })
    expect(chamada.includes('«')).toBe(false)
    // o texto inteiro passa por dentro da chamada, inclusive a marca de cifrão que fechava o literal antigo
    expect(chamada.includes('$mudancas$')).toBe(true)
    const [r] = await q(chamada)
    expect(r.conexoes_aplicar).toBe(1)

    const [h] = await q(`select h.motivo, h.depois from public.conexoes_historico h
      join public.conexoes_obra_linhas l on l.id = h.linha_id where l.obra_id = ${obra.id} and h.origem = 'ia_chat'`)
    expect(h.motivo).toBe(HOSTIL)
    expect(h.depois).toEqual({ corte: '55', alterada: true })
    expect(await q('select n from public.canario')).toEqual([{ n: 1 }])
    expect((await q(`select count(*)::int as n from public.conexoes_obras`))[0].n).toBe(2)
    // a outra obra e o modelo não mudaram
    expect(await q(`select corte from public.conexoes_linhas where tag = '#AA1'`)).toEqual([{ corte: '40' }])
  })

  it('o exemplo completo do roteiro aplica as três mudanças, e linha retirada não volta na leitura', async () => {
    const [obra] = await q(`select id from public.conexoes_obras where nome = 'Obra BB'`)
    const [r] = await q(trocar(bloco('aplicar-exemplo'), { '123': String(obra.id) }))
    expect(r.conexoes_aplicar).toBe(3)
    expect(await q(`select tag, corte, alterada, retirada, montado from public.conexoes_obra_linhas
      where obra_id = ${obra.id} order by bloco, ordem`)).toEqual([
      { tag: '#AA1', corte: '55', alterada: true, retirada: false, montado: false },
      { tag: '#AA2', corte: '40', alterada: false, retirada: false, montado: false },
      { tag: '#AA3', corte: '20', alterada: false, retirada: true, montado: false },
      { tag: '#AA9', corte: '30', alterada: true, retirada: false, montado: false },
    ])
    await banco.db.exec(`update public.conexoes_obra_linhas set obs = 'obs inventada' where obra_id = ${obra.id}`)
    const lidas = await q(trocar(bloco('ler-linhas'), { '123': String(obra.id) }))
    expect(lidas.map((l) => l.tag)).toEqual(['#AA1', '#AA2', '#AA9'])
  })
})
