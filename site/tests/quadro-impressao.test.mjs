import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ERRO_BROWSER_PRINT, enviarZpl, imprimirPlanoB, listarImpressoras } from '../src/quadro/impressao.ts'

const resposta = (corpo, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => corpo, text: async () => JSON.stringify(corpo) })
const ZT230 = { name: 'ZDesigner ZT230', uid: 'abc-1', connection: 'usb', deviceType: 'printer' }

test('lista as impressoras pelo https://localhost:9101 primeiro', async () => {
  const chamadas = []
  const f = async url => { chamadas.push(url); return resposta({ printer: [ZT230] }) }
  const lista = await listarImpressoras(f)
  assert.deepEqual(lista.map(i => [i.nome, i.uid]), [['ZDesigner ZT230', 'abc-1']])
  assert.deepEqual(chamadas, ['https://localhost:9101/available'])
})

test('se o 9101 falha, tenta http://localhost:9100', async () => {
  const chamadas = []
  const f = async url => {
    chamadas.push(url)
    if (url.startsWith('https://')) throw new TypeError('Failed to fetch')
    return resposta({ printer: [ZT230] })
  }
  assert.equal((await listarImpressoras(f)).length, 1)
  assert.deepEqual(chamadas, ['https://localhost:9101/available', 'http://localhost:9100/available'])
})

test('com as duas portas falhando, lança o erro padrão e orienta o plano B', async () => {
  const f = async () => { throw new TypeError('Failed to fetch') }
  await assert.rejects(() => listarImpressoras(f), { message: ERRO_BROWSER_PRINT })
  assert.match(ERRO_BROWSER_PRINT, /plano B/)
  assert.match(ERRO_BROWSER_PRINT, /seleção foi mantida/)
})

test('resposta sem impressoras devolve lista vazia, não erro', async () => {
  assert.deepEqual(await listarImpressoras(async () => resposta({ printer: [] })), [])
  assert.deepEqual(await listarImpressoras(async () => resposta({})), [])
})

test('enviarZpl faz POST /write com device e data em text/plain', async () => {
  const [impressora] = await listarImpressoras(async () => resposta({ printer: [ZT230] }))
  let pedido
  const f = async (url, opcoes) => { pedido = { url, opcoes }; return resposta({}) }
  await enviarZpl('^XA^XZ', impressora, f)
  assert.equal(pedido.url, 'https://localhost:9101/write')
  assert.equal(pedido.opcoes.method, 'POST')
  assert.match(pedido.opcoes.headers['Content-Type'], /^text\/plain/)
  assert.deepEqual(JSON.parse(pedido.opcoes.body), { device: ZT230, data: '^XA^XZ' })
})

test('enviarZpl com o Browser Print fora do ar lança o erro padrão', async () => {
  const f = async () => { throw new TypeError('Failed to fetch') }
  await assert.rejects(() => enviarZpl('^XA^XZ', { nome: 'x', uid: 'y' }, f), { message: ERRO_BROWSER_PRINT })
})

test('imprimirPlanoB escreve o HTML na janela e chama print', () => {
  const chamadas = []
  const janela = { document: { write: h => chamadas.push(['write', h]), close: () => chamadas.push(['close']) }, focus: () => chamadas.push(['focus']), print: () => chamadas.push(['print']) }
  imprimirPlanoB('<p>oi</p>', janela)
  assert.deepEqual(chamadas.map(c => c[0]), ['write', 'close', 'focus', 'print'])
  assert.equal(chamadas[0][1], '<p>oi</p>')
})

test('imprimirPlanoB sem janela (bloqueador de pop-up) avisa em vez de falhar calado', () => {
  assert.throws(() => imprimirPlanoB('<p>oi</p>', null), /pop-up/i)
})
