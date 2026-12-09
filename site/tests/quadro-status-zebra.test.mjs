import assert from 'node:assert/strict'
import { test } from 'node:test'
import { explicarStatus, lerStatusHS, medidaEtiqueta } from '../src/quadro/status-zebra.ts'
import { lerDaImpressora, pedirStatus } from '../src/quadro/impressao.ts'

const STX = String.fromCharCode(2), ETX = String.fromCharCode(3)
const hs = (um, dois) => `${STX}${um}${ETX}\r\n${STX}${dois}${ETX}\r\n${STX}0000,0${ETX}\r\n`
const OK = hs('030,0,0,0240,000,0,0,0,000,0,0,0', '000,0,0,0,1,2,6,0,00000000,1,000')

test('impressora sem problema: nenhuma frase, modo transferência térmica', () => {
  const s = lerStatusHS(OK)
  assert.equal(s.comprimentoEtiquetaPontos, 240)
  assert.equal(s.transferenciaTermica, true)
  assert.deepEqual(explicarStatus(s), [])
})

test('sem ribbon e em pausa (SUPPLIES e PAUSE acesas) aponta o ribbon primeiro', () => {
  const s = lerStatusHS(hs('030,0,1,0240,002,0,0,0,000,0,0,0', '000,0,0,1,1,2,6,0,00000000,1,000'))
  assert.equal(s.semRibbon, true)
  assert.equal(s.pausada, true)
  const frases = explicarStatus(s)
  assert.match(frases[0], /Sem ribbon/)
  assert.ok(frases.some(f => /aperte PAUSE/.test(f)))
  assert.ok(frases.some(f => /2 trabalho\(s\) esperando/.test(f)))
})

test('sem etiqueta, tampa aberta e cabeça fria viram avisos próprios', () => {
  const s = lerStatusHS(hs('030,1,1,0240,000,0,0,0,000,0,1,0', '000,0,1,0,1,2,6,0,00000000,1,000'))
  assert.equal(s.semEtiqueta, true); assert.equal(s.cabecaAberta, true); assert.equal(s.subtemperatura, true)
  const texto = explicarStatus(s).join(' ')
  assert.match(texto, /tampa/); assert.match(texto, /Sem etiqueta/); assert.match(texto, /fria/)
})

test('térmica direta avisa que o site manda ribbon', () => {
  const s = lerStatusHS(hs('030,0,0,0240,000,0,0,0,000,0,0,0', '000,0,0,0,0,2,6,0,00000000,1,000'))
  assert.match(explicarStatus(s).join(' '), /térmica direta/)
})

test('resposta vazia ou torta não vira status', () => {
  assert.equal(lerStatusHS(''), null)
  assert.equal(lerStatusHS('lixo'), null)
})

test('pedirStatus manda ~HS e depois lê a resposta pelo /read', async () => {
  const chamadas = []
  const f = async (url, opcoes) => { chamadas.push([url.replace(/^https:\/\/localhost:9101/, ''), opcoes.body]); return { ok: true, text: async () => OK, json: async () => ({}) } }
  const impressora = { nome: 'ZT230', uid: 'u1' }
  const texto = await pedirStatus(impressora, f, 0)
  assert.equal(texto, OK)
  // primeiro descarta respostas antigas (/read), depois pede (/write ~HS) e lê (/read)
  assert.deepEqual(chamadas.map(c => c[0]), ['/read', '/write', '/read'])
  assert.match(chamadas[1][1], /~HS/)
  assert.equal(await lerDaImpressora(impressora, f), OK)
})

test('status real de uma ZT230 sem etiqueta: aponta etiqueta, pausa, 38 trabalhos e não acusa ribbon', () => {
  const s = lerStatusHS(hs('030,1,1,0178,038,0,0,0,000,0,0,0', '001,0,0,0,1,2,6,0,00000001,1,000'))
  assert.equal(s.semEtiqueta, true); assert.equal(s.pausada, true); assert.equal(s.semRibbon, false); assert.equal(s.cabecaAberta, false)
  assert.equal(s.formatosNoBuffer, 38)
  const frases = explicarStatus(s).join(' | ')
  assert.match(frases, /Sem etiqueta/); assert.match(frases, /38 trabalho/); assert.doesNotMatch(frases, /Sem ribbon/)
  assert.equal(medidaEtiqueta(s), 'A impressora mede a etiqueta com 14,8 mm de comprimento (178 pontos).')
})

import { escolherParaStatus } from '../src/quadro/impressao.ts'

const usb = (uid) => ({ nome: uid, uid, bruto: { connection: 'usb' } })
const fila = (uid) => ({ nome: uid, uid, bruto: { connection: 'driver' } })

test('status: respeita a impressora direta que o operador selecionou, mesmo havendo outra antes', () => {
  assert.equal(escolherParaStatus([usb('A'), usb('B')], 'B').destino.uid, 'B')
})

test('status: selecionada é fila do driver e há uma só USB → usa a USB', () => {
  assert.equal(escolherParaStatus([fila('ZT230-driver'), usb('52j')], 'ZT230-driver').destino.uid, '52j')
  assert.equal(escolherParaStatus([fila('ZT230-driver'), usb('52j')], '').destino.uid, '52j')
})

test('status: várias USB e seleção em fila do driver → pede para escolher, sem adivinhar', () => {
  const r = escolherParaStatus([fila('d'), usb('A'), usb('B')], 'd')
  assert.equal(r.destino, undefined)
  assert.match(r.motivo, /mais de uma impressora/)
})

test('status: só filas do driver → explica que falta a conexão USB', () => {
  assert.match(escolherParaStatus([fila('d1'), fila('d2')], 'd1').motivo, /USB/)
  assert.match(escolherParaStatus([], '').motivo, /USB/)
})
