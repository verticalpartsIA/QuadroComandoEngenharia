import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CSS_ETIQUETAS, PONTOS_POR_MM, componentesZpl, dividirComponente, etiquetaQuadroZpl, etiquetaZpl, fiosZpl, linhaZpl, linhasZpl, paginasHtml } from '../src/quadro/zpl.ts'

const comp = (id, linhas = ['QF', 'CHAVE GERAL']) => ({ id, itemId: id, familia: 'componente', bloco: 'quadro', linhas, pendente: false, excede: false, editada: false })
const fio = (id, borne, componente) => ({
  id, itemId: id, familia: 'fio', bloco: 'botoeira-inspecao', linhas: [borne, componente, borne],
  pontaA: { borne, componente }, pontaB: { borne: 'CIS1:1', componente: 'BOTOEIRA' }, pendente: false, excede: false, editada: false
})
const quadro = { id: 'quadro#1', itemId: 'quadro', familia: 'quadro', bloco: 'quadro', linhas: ['A-1'], pendente: false, excede: false, editada: false }
const fds = zpl => [...zpl.matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1])

test('12 pontos por milímetro (300 dpi)', () => assert.equal(PONTOS_POR_MM, 12))

test('linhaZpl com 4 fios (15 × 25 mm, altura × largura): cabeçalho, rodapé e colunas em 0, 312, 624 e 936', () => {
  const zpl = linhaZpl([fio('a', 'K:1', 'X'), fio('b', 'K:2', 'X'), fio('c', 'K:3', 'X'), fio('d', 'K:4', 'X')])
  assert.ok(zpl.startsWith('^XA^MTT^CI28^PW1236^LL180^LH0,0'))
  assert.ok(zpl.endsWith('^PQ1,0,1,Y^XZ'))
  for (const x of [0, 312, 624, 936]) assert.ok(zpl.includes(`^FO${x + 60},0^GB`), `falta coluna x=${x}`)
})

test('null deixa o vão vazio', () => {
  const zpl = linhaZpl([fio('a', 'K:1', 'X'), null, fio('c', 'K:3', 'X'), null])
  assert.ok(zpl.includes('^FO60,0^GB') && zpl.includes('^FO684,0^GB'))
  assert.ok(!zpl.includes('^FO372,0^GB') && !zpl.includes('^FO996,0^GB'))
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
  const longa = etiquetaZpl(comp('a', ['MCTC-KCB-B4A-OVP', 'Overvoltage Protection Circuit']), 0)
  assert.equal(longa.excede, false)
  const alturas = [...longa.zpl.matchAll(/\^A0N,(\d+),/g)].map(m => Number(m[1]))
  assert.ok(alturas.length >= 2 && alturas.every(a => a >= 24 && a < 84))
})

test('etiquetaQuadroZpl calcula largura e altura por tamanho × 12', () => {
  const d = { numero: 'DEMO-001', cliente: 'Cliente', obra: 'Obra', destino: 'Rua Exemplo, 100', tensao: 220, potenciaKw: 7.5 }
  const pequena = etiquetaQuadroZpl(d, { larguraMm: 100, alturaMm: 100 })
  assert.ok(pequena.includes('^PW1200') && pequena.includes('^LL1200'))
  assert.ok(etiquetaQuadroZpl(d, { larguraMm: 150, alturaMm: 150 }).includes('^PW1800'))
  const textos = fds(pequena)
  assert.ok(textos.includes('PEDIDO DEMO-001') && textos.includes('DESTINO: Rua Exemplo, 100') && textos.some(t => t.includes('220 V') && t.includes('7,5 kW')))
})

test('caracteres de controle do ZPL não entram no texto', () => {
  const { zpl } = etiquetaZpl(comp('a', ['A^B~C', 'D']), 0)
  assert.ok(fds(zpl).includes('A B C'))
})

test('componentes saem em 30 mm de altura por 50 de largura, 2 por linha: PW1212, LL360 e colunas em 0 e 612', () => {
  const zpl = componentesZpl([comp('a'), comp('b')])
  assert.equal((zpl.match(/\^XA/g) ?? []).length, 1)
  assert.ok(zpl.startsWith('^XA^MTT^CI28^PW1212^LL360^LH0,0'))
  for (const x of [0, 612]) assert.ok(zpl.includes(`^FO${x},`), `falta coluna x=${x}`)
  assert.ok(zpl.includes('^FB600,1,0,C,0'), 'largura de 50 mm = 600 pontos')
  assert.equal((componentesZpl([comp('1'), comp('2'), comp('3')]).match(/\^XA/g) ?? []).length, 2)
})

test('componentes e fios são trabalhos separados (rolos diferentes) e o quadro fica de fora', () => {
  const todas = [comp('1'), comp('2'), fio('f1', 'K:1', 'X'), fio('f2', 'K:2', 'X'), quadro]
  assert.ok(componentesZpl(todas).includes('^LL360') && !componentesZpl(todas).includes('^LL180'))
  assert.ok(fiosZpl(todas).includes('^LL180') && !fiosZpl(todas).includes('^LL360'))
  assert.equal((linhasZpl(todas).match(/\^XA/g) ?? []).length, 2)
  assert.equal(fiosZpl([comp('1')]), '')
})

test('a MCTC-KCB-B4A-OVP cabe inteira numa linha em 30 × 50 mm (altura × largura)', () => {
  const d = dividirComponente('MCTC-KCB-B4A-OVP', 'Overvoltage Protection Circuit')
  assert.equal(d.excede, false)
  assert.deepEqual(d.tag, ['MCTC-KCB-B4A-OVP'])
  assert.ok(d.alturaTag >= 36, 'letra de pelo menos 3 mm')
})

test('tag bem longa quebra nos hífens em 30 × 50 mm', () => {
  const d = dividirComponente('MCTC-KCB-B4A-OVP-EXTRA-GRANDE', 'Overvoltage Protection Circuit')
  assert.equal(d.excede, false)
  assert.equal(d.tag.join(''), 'MCTC-KCB-B4A-OVP-EXTRA-GRANDE')
  assert.ok(d.tag.length > 1 && d.tag.length <= 4 && d.tag.slice(0, -1).every(l => l.endsWith('-')))
  assert.ok(d.alturaTag >= 24 && d.alturaDescricao >= 24)
  assert.equal(dividirComponente('X'.repeat(40), '').excede, true)
})

test('paginasHtml: 5 fios geram 2 páginas de 103 × 15 mm e 5 componentes geram 3 páginas de 101 × 30 mm', () => {
  const fios = ['1', '2', '3', '4', '5'].map(n => fio(n, `K:${n}`, 'X'))
  const html = paginasHtml(fios)
  assert.equal((html.match(/class="pagina"/g) ?? []).length, 2)
  assert.ok(html.includes('href="/etiquetas-impressao.css"'))
  assert.ok(CSS_ETIQUETAS.includes('@page { size: 103mm 15mm }'))
  const comps = paginasHtml([comp('1'), comp('2'), comp('3'), comp('4'), comp('5')])
  assert.equal((comps.match(/class="pagina comp"/g) ?? []).length, 3)
  assert.ok(CSS_ETIQUETAS.includes('@page comp { size: 101mm 30mm }') && CSS_ETIQUETAS.includes('.et.c { width: 50mm; height: 30mm;'))
})

test('paginasHtml escapa HTML do texto da etiqueta', () => {
  const html = paginasHtml([comp('1', ['<b>QF</b>', 'A&B'])])
  assert.ok(!html.includes('<b>QF</b>') && html.includes('&lt;b&gt;') && html.includes('A&amp;B'))
})

test('blocos WEG saem em 15 × 25 mm só com o texto no meio, junto dos fios e fora do rolo de componentes', async () => {
  const { ehBlocoWeg, vaiNoRoloDeComponentes } = await import('../src/quadro/zpl.ts')
  const weg = { ...comp('MES1'), id: 'bloco-mes1#1', bloco: 'comp-d-botoeira-inspecao', linhas: ['MES1', 'NF'] }
  const outro = comp('QFB1')
  assert.equal(ehBlocoWeg(weg), true); assert.equal(vaiNoRoloDeComponentes(weg), false)
  assert.equal(vaiNoRoloDeComponentes(outro), true)
  assert.equal(componentesZpl([weg, outro]).includes('MES1'), false, 'bloco WEG não vai no rolo 30 × 50')
  const zpl = fiosZpl([weg])
  assert.ok(zpl.includes('^LL180') && zpl.includes('^PW1236'))
  assert.ok(zpl.includes('^FDMES1^FS') && zpl.includes('^FDNF^FS'))
  assert.ok(!zpl.includes('^GB') && !/\^A0R/.test(zpl), 'sem faixas de borne nem texto girado')
  assert.ok(zpl.includes('^FB288,1,0,C,0'), 'texto centrado na largura útil')
  assert.ok(zpl.includes('^A0N,24,19^FB288,1,0,C,0^FDNF^FS'), 'NF/NA com letra de 2,0 mm (24 pontos)')
  assert.equal(etiquetaZpl(weg, 0).excede, false)
  const html = paginasHtml([weg])
  assert.ok(html.includes('class="pagina"') && html.includes('class="et t"') && !html.includes('class="pagina comp"'))
})
