import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CSS_ETIQUETAS, PONTOS_POR_MM, etiquetaQuadroZpl, etiquetaZpl, linhaZpl, linhasZpl, paginasHtml } from '../src/quadro/zpl.ts'

const comp = (id, linhas = ['QF', 'CHAVE GERAL']) => ({ id, itemId: id, familia: 'componente', bloco: 'quadro', linhas, pendente: false, excede: false, editada: false })
const fio = (id, borne, componente) => ({
  id, itemId: id, familia: 'fio', bloco: 'botoeira-inspecao', linhas: [borne, componente, borne],
  pontaA: { borne, componente }, pontaB: { borne: 'CIS1:1', componente: 'BOTOEIRA' }, pendente: false, excede: false, editada: false
})
const quadro = { id: 'quadro#1', itemId: 'quadro', familia: 'quadro', bloco: 'quadro', linhas: ['A-1'], pendente: false, excede: false, editada: false }
const fds = zpl => [...zpl.matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1])

test('12 pontos por milímetro (300 dpi)', () => assert.equal(PONTOS_POR_MM, 12))

test('linhaZpl com 4 etiquetas: cabeçalho, rodapé e colunas em 0, 312, 624 e 936', () => {
  const zpl = linhaZpl([comp('a'), comp('b'), comp('c'), comp('d')])
  assert.ok(zpl.startsWith('^XA^MTT^CI28^PW1236^LL180^LH0,0'))
  assert.ok(zpl.endsWith('^PQ1,0,1,Y^XZ'))
  for (const x of [0, 312, 624, 936]) assert.ok(zpl.includes(`^FO${x},`), `falta coluna x=${x}`)
})

test('null deixa o vão vazio', () => {
  const zpl = linhaZpl([comp('a'), null, comp('c'), null])
  assert.ok(zpl.includes('^FO0,') && zpl.includes('^FO624,'))
  assert.ok(!zpl.includes('^FO312,') && !zpl.includes('^FO936,'))
})

test('a bandeira repete o borne KY4:12 nas duas extremidades e põe o componente no meio', () => {
  const { zpl } = etiquetaZpl(fio('f', 'KY4:12', 'KCB-B4A'), 0)
  const textos = fds(zpl)
  assert.equal(textos.filter(t => t === 'KY4:12').length, 2)
  assert.equal(textos.filter(t => t === 'KCB-B4A').length, 1)
  assert.ok(zpl.includes('^A0R'), 'borne na vertical')
})

test('texto curto cabe; texto de 60 caracteres excede', () => {
  assert.equal(etiquetaZpl(comp('a'), 0).excede, false)
  assert.equal(etiquetaZpl(comp('b', ['QF', 'X'.repeat(60)]), 0).excede, true)
  assert.equal(etiquetaZpl(fio('f', 'K'.repeat(40), 'KCB'), 0).excede, true)
})

test('tag longa encolhe a fonte em vez de excedir', () => {
  const longa = etiquetaZpl(comp('a', ['KCB-B4A', 'PLACA INTERFACE']), 0)
  assert.equal(longa.excede, false)
  const alturas = [...longa.zpl.matchAll(/\^A0N,(\d+),/g)].map(m => Number(m[1]))
  assert.ok(alturas[0] < 60 && alturas[0] >= 24)
})

test('etiquetaQuadroZpl calcula largura e altura por tamanho × 12', () => {
  const d = { numero: 'DEMO-001', destino: 'Rua Exemplo, 100', tensao: 220, potenciaKw: 7.5 }
  const pequena = etiquetaQuadroZpl(d, { larguraMm: 100, alturaMm: 100 })
  assert.ok(pequena.includes('^PW1200') && pequena.includes('^LL1200'))
  assert.ok(etiquetaQuadroZpl(d, { larguraMm: 150, alturaMm: 150 }).includes('^PW1800'))
  const textos = fds(pequena)
  assert.ok(textos.includes('DEMO-001') && textos.includes('Rua Exemplo, 100') && textos.some(t => t.includes('220 V') && t.includes('7,5 kW')))
})

test('caracteres de controle do ZPL não entram no texto', () => {
  const { zpl } = etiquetaZpl(comp('a', ['A^B~C', 'D']), 0)
  assert.ok(fds(zpl).includes('A B C'))
})

test('linhasZpl agrupa de 4 em 4 e deixa a etiqueta do quadro de fora', () => {
  const cinco = [comp('1'), comp('2'), comp('3'), comp('4'), comp('5'), quadro]
  assert.equal((linhasZpl(cinco).match(/\^XA/g) ?? []).length, 2)
})

test('paginasHtml: 5 etiquetas geram 2 páginas de 103 × 15 mm', () => {
  const html = paginasHtml([comp('1'), comp('2'), comp('3'), comp('4'), comp('5')])
  assert.equal((html.match(/class="pagina"/g) ?? []).length, 2)
  assert.ok(html.includes('href="/etiquetas-impressao.css"'))
  assert.ok(CSS_ETIQUETAS.includes('@page { size: 103mm 15mm }'))
})

test('paginasHtml escapa HTML do texto da etiqueta', () => {
  const html = paginasHtml([comp('1', ['<b>QF</b>', 'A&B'])])
  assert.ok(!html.includes('<b>QF</b>') && html.includes('&lt;b&gt;') && html.includes('A&amp;B'))
})
