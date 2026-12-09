import assert from 'node:assert/strict'
import { test } from 'node:test'
import { acharRevisao, validarCatalogo } from '../src/quadro/catalogo.ts'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { lerBlocosBotoeira, lerDestinosBotoeira, lerFios, lerListaMateriais, montarRevisao } from '../tools/build-catalogo.ts'

const csv = [
  'QUADRO DE COMANDO NICE3000 MRL 15KW/380V BST VERTICAL PARTS;;;;;;',
  'Total de quadros a serem fabricados:;;;1;;;',
  ' TIPO ; ITEM ;CÓDIGO;DESCRIÇÃO DO ITEM;QTD;QTD TOTAL;',
  'FIXO;1;VPMP-111;ITEM SÓ DO 15KW;1;1;',
  'QUADRO DE COMANDO NICE3000 MRL 7,5KW/220V BST VERTICAL PARTS;;;;;;',
  'Total de quadros a serem fabricados:;;;10;;;',
  ' TIPO ; ITEM ;CÓDIGO;DESCRIÇÃO DO ITEM;QTD;QTD TOTAL;',
  'FIXO;17;VPMP-504;BARRAMENTO TERRA 6 POLOS;1;1;',
  'VARIÁVEL;36;VPMP-884;CABO FLEXÍVEL 750V - 6,0MM - VERDE/AMARELO;1,5;1,5;',
  'FIXO;10;VPMP-870;DISJUNTOR DE SEGURANÇA;1;1;',
  ';;VPMP-242;ABRACADEIRA DE NYLON - 160 X 2,5MM (NATURAL);30;30;',
  ''
].join('\r\n')

const variante = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
const partes = [
  { tag: 'QFB1', local: 'Control cabinat', significado: 'Safety circuit breaker', posicao: '/10.6:D' },
  { tag: 'PES1', local: 'Hoistway', significado: 'Handle stop button', posicao: '/42.2:B' }
]
const materiais = () => lerListaMateriais(csv, '7,5KW/220V')

test('lerListaMateriais lê só a seção da variante pedida e converte quantidade com vírgula', () => {
  const lista = materiais()
  assert.equal(lista.length, 4)
  assert.ok(!lista.some(m => m.codigo === 'VPMP-111'))
  assert.deepEqual(lista.find(m => m.codigo === 'VPMP-884'),
    { codigo: 'VPMP-884', descricao: 'CABO FLEXÍVEL 750V - 6,0MM - VERDE/AMARELO', quantidade: 1.5, tipo: 'variavel' })
  assert.equal(lista.find(m => m.codigo === 'VPMP-504').tipo, 'fixo')
})

test('linha do CSV sem tipo entra como fixa e fica registrada nas pendências', () => {
  const { pendencias } = montarRevisao({ variante, materiais: materiais(), partes: [], mapa: {}, revisao: 1 })
  assert.ok(pendencias.includes('tipo em branco: VPMP-242'))
})

test('item do CSV sem mapa vira item com a tag igual ao código e uma pendência', () => {
  const { revisao, pendencias } = montarRevisao({ variante, materiais: materiais(), partes: [], mapa: {}, revisao: 1 })
  const barramento = revisao.itens.find(i => i.codigoPeca === 'VPMP-504')
  assert.equal(barramento.tag, 'VPMP-504')
  assert.equal(barramento.fonte, 'csv')
  assert.ok(pendencias.includes('tag sem mapa: VPMP-504'))
})

test('item da Parts list sem mapa fica sem código de peça e só entra o que é do quadro', () => {
  const { revisao, pendencias } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, revisao: 1 })
  const disjuntor = revisao.itens.find(i => i.tag === 'QFB1')
  assert.equal(disjuntor.codigoPeca, null)
  assert.equal(disjuntor.fonte, 'zl')
  assert.ok(pendencias.includes('código sem mapa: QFB1'))
  assert.ok(!revisao.itens.some(i => i.tag === 'PES1'))
})

test('com o mapa preenchido o item sai completo e o código não é repetido', () => {
  const { revisao, pendencias } = montarRevisao({ variante, materiais: materiais(), partes, mapa: { QFB1: 'VPMP-870' }, revisao: 1 })
  const disjuntor = revisao.itens.find(i => i.tag === 'QFB1')
  assert.equal(disjuntor.codigoPeca, 'VPMP-870')
  assert.equal(disjuntor.descricao, 'DISJUNTOR DE SEGURANÇA')
  assert.equal(revisao.itens.filter(i => i.codigoPeca === 'VPMP-870').length, 1)
  assert.ok(!pendencias.some(p => p.includes('QFB1') || p.includes('VPMP-870')))
})

test('mapa que aponta para código ausente da lista de materiais vira pendência', () => {
  const { pendencias } = montarRevisao({ variante, materiais: materiais(), partes, mapa: { QFB1: 'VPMP-999' }, revisao: 1 })
  assert.ok(pendencias.includes('mapa aponta para código fora da lista de materiais: QFB1 → VPMP-999'))
})

test('a revisão montada passa em validarCatalogo e traz o item da etiqueta do quadro', () => {
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, revisao: 1 })
  assert.equal(revisao.chave, 'mrl-220v-7.5kw')
  assert.equal(revisao.diagrama, 'ZL')
  assert.ok(revisao.itens.some(i => i.etiqueta.familia === 'quadro'))
  assert.equal(validarCatalogo({ revisoes: [revisao] }).revisoes.length, 1)
})

test('material com quantidade zero na lista fica fora do catálogo e vira pendência', () => {
  const lista = [...materiais(), { codigo: 'VPMP-793', descricao: 'CONECTOR MINIFIT', quantidade: 0, tipo: 'fixo' }]
  const { revisao, pendencias } = montarRevisao({ variante, materiais: lista, partes: [], mapa: {}, revisao: 1 })
  assert.ok(!revisao.itens.some(i => i.codigoPeca === 'VPMP-793'))
  assert.ok(pendencias.includes('quantidade zero na lista de materiais, fora do catálogo: VPMP-793'))
  assert.equal(validarCatalogo({ revisoes: [revisao] }).revisoes.length, 1)
})

test('endereço do painel entra no item quando há mapa e vira pendência quando falta', () => {
  const comMapa = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, enderecos: { QFB1: 'N2-E1' }, revisao: 1 })
  assert.equal(comMapa.revisao.itens.find(i => i.tag === 'QFB1').endereco, 'N2-E1')
  assert.ok(!comMapa.pendencias.some(p => p.startsWith('endereço sem mapa')))
  const semEndereco = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, enderecos: {}, revisao: 1 })
  assert.ok(semEndereco.pendencias.includes('endereço sem mapa: QFB1'))
  assert.equal(semEndereco.revisao.itens.find(i => i.tag === 'QFB1').endereco, undefined)
})

test('catálogo com endereço vazio é recusado', () => {
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, enderecos: { QFB1: 'N2-E1' }, revisao: 1 })
  revisao.itens.find(i => i.tag === 'QFB1').endereco = ' '
  assert.throws(() => validarCatalogo({ revisoes: [revisao] }), /endereço vazio/)
})

const textoFios = readFileSync(new URL('../catalogo/fontes/fios-rev30-10.txt', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

test('a lista de fios é a do banco: 126 linhas e o mesmo md5 da tabela conexoes_linhas', () => {
  const md5 = createHash('md5').update(textoFios.replace(/\n$/, '')).digest('hex')
  assert.equal(md5, '57252d684616f583c14f0adeda1dd4d0')
  assert.equal(lerFios(textoFios).length, 126)
})

test('cada fio vira um item com duas pontas e as etiquetas saem duas por fio', () => {
  const fios = lerFios(textoFios)
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, fios, revisao: 1 })
  const deFio = revisao.itens.filter(i => i.etiqueta.familia === 'fio')
  assert.equal(deFio.length, 126)
  const f = deFio.find(i => i.tag === '#001')
  assert.deepEqual(f.etiqueta, { familia: 'fio', pontaA: { borne: 'U', componente: 'NICE3000' }, pontaB: { borne: '1', componente: 'SW' } })
  assert.doesNotThrow(() => validarCatalogo({ revisoes: [revisao] }))
})

test('fio em borne que a peça montada não tem sai com aviso; jumper só de bancada também', () => {
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, fios: lerFios(textoFios), revisao: 1 })
  const aviso = tag => revisao.itens.find(i => i.tag === tag).aviso
  assert.match(aviso('#049'), /SW montado.*73/)
  assert.match(aviso('#025'), /BY montado.*11/)
  assert.match(aviso('#079'), /SOMENTE BANCADA/)
  assert.equal(aviso('#001'), undefined)
})

test('lerFios recusa linha com número errado de campos', () => {
  assert.throws(() => lerFios('1|1|#013|PE'), /linha 1/)
})

const textoBlocos = readFileSync(new URL('../catalogo/fontes/botoeira-inspecao-blocos.txt', import.meta.url), 'utf8')

test('botoeira de inspeção: 17 blocos WEG, 4 NF e 13 NA', () => {
  const blocos = lerBlocosBotoeira(textoBlocos)
  assert.equal(blocos.length, 17)
  assert.equal(blocos.filter(b => b.tipo === 'NF').length, 4)
  assert.equal(blocos.filter(b => b.tipo === 'NA').length, 13)
  assert.throws(() => lerBlocosBotoeira('MES1|NF|MES|x'), /17 blocos/)
})

test('botoeira de inspeção sai com 17 etiquetas de componente e 34 bandeiras de terminal', () => {
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, blocosBotoeira: lerBlocosBotoeira(textoBlocos), revisao: 1 })
  const comp = revisao.itens.filter(i => i.bloco === 'comp-d-botoeira-inspecao')
  const band = revisao.itens.filter(i => i.bloco === 'bandeiras-botoeira-inspecao')
  assert.equal(comp.length, 17)
  assert.equal(band.length * 2, 34)
  const nf = band.find(i => i.tag === 'CIS2:1-2')
  assert.deepEqual(nf.etiqueta, { familia: 'fio', pontaA: { borne: '1', componente: 'CIS2' }, pontaB: { borne: '2', componente: 'CIS2' } })
  const na = band.find(i => i.tag === 'CIU1:3-4')
  assert.equal(na.etiqueta.pontaA.borne, '3')
  assert.equal(na.etiqueta.pontaB.borne, '4')
  assert.doesNotThrow(() => validarCatalogo({ revisoes: [revisao] }))
})

const textoDestinos = readFileSync(new URL('../catalogo/fontes/botoeira-inspecao-destinos.txt', import.meta.url), 'utf8')

test('botoeira de inspeção: um destino para cada um dos 34 terminais, e recusa terminal que não existe', () => {
  const blocos = lerBlocosBotoeira(textoBlocos)
  const destinos = lerDestinosBotoeira(textoDestinos, blocos)
  assert.equal(destinos.length, 34)
  assert.deepEqual(destinos.find(d => d.terminal === 'SZS1:1').destinos, [{ componente: 'DQFB1', borne: '2' }])
  assert.equal(destinos.filter(d => d.destinos.length === 2).length, 5)
  assert.throws(() => lerDestinosBotoeira('MES1:3|KY4:9', blocos), /inválido/)
  assert.throws(() => lerDestinosBotoeira('MES1:1|KY4:9', blocos), /Faltam/)
})

test('as bandeiras de destino saem uma por terminal (34), sem a segunda ponta', () => {
  const blocosBotoeira = lerBlocosBotoeira(textoBlocos)
  const { revisao } = montarRevisao({ variante, materiais: materiais(), partes, mapa: {}, blocosBotoeira, destinosBotoeira: lerDestinosBotoeira(textoDestinos, blocosBotoeira), revisao: 1 })
  const destino = revisao.itens.filter(i => i.bloco === 'destinos-botoeira-inspecao')
  assert.equal(destino.length, 34)
  assert.ok(destino.every(i => i.etiqueta.umaPonta === true))
  assert.deepEqual(destino.find(i => i.id === 'destino-szs1-1').etiqueta.pontaA, { borne: '2', componente: 'DQFB1' })
  assert.ok(destino.find(i => i.id === 'destino-cis1-1').aviso)
  assert.doesNotThrow(() => validarCatalogo({ revisoes: [revisao] }))
})

test('as revisões r1 (de antes) e r2 (botoeira) convivem; pedido antigo continua na r1', () => {
  const ler = nome => JSON.parse(readFileSync(new URL(`../catalogo/${nome}`, import.meta.url), 'utf8')).revisoes
  const catalogo = validarCatalogo({ revisoes: [...ler('mrl-220v-7.5kw.r1.json'), ...ler('mrl-220v-7.5kw.r2.json'), ...ler('mrl-220v-7.5kw.r3.json'), ...ler('mrl-220v-7.5kw.r4.json')] })
  const v = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
  assert.equal(acharRevisao(catalogo, v).revisao, 4)
  const r1 = acharRevisao(catalogo, v, 1)
  assert.ok(r1.itens.some(i => i.id === 'ciu'))
  assert.ok(!r1.itens.some(i => i.bloco === 'destinos-botoeira-inspecao'))
  assert.equal(acharRevisao(catalogo, v, 2).itens.filter(i => i.bloco === 'destinos-botoeira-inspecao').length, 34)
})

test('r3 dá código de peça a 16 componentes e deixa 9 pendentes; r2 continua como foi publicada', () => {
  const ler = nome => JSON.parse(readFileSync(new URL(`../catalogo/${nome}`, import.meta.url), 'utf8')).revisoes[0]
  const r3 = ler('mrl-220v-7.5kw.r3.json')
  const cod = tag => r3.itens.find(i => i.tag === tag).codigoPeca
  assert.equal(cod('QFB1'), 'VPMP-333')
  assert.equal(cod('DQFB2'), 'VPMP-761')
  assert.equal(cod('TRF'), 'VPMP-898')
  assert.equal(cod('NICE-L-C-40XX'), 'VPB-196')
  const pendentes = r3.itens.filter(i => i.etiqueta.familia === 'componente' && i.codigoPeca === null).map(i => i.tag).sort()
  assert.deepEqual(pendentes, ['CTRL', 'DRT-A', 'LIHS1', 'MCTC-KCB-B4A-F1', 'MCTC-KCB-B4A-F2', 'MCTC-KCB-B4A-F3', 'MCTC-KCB-B4A-OVP', 'MCTC-PG-E', 'QFB4'])
  assert.equal(ler('mrl-220v-7.5kw.r2.json').itens.find(i => i.tag === 'TRF').codigoPeca, null)
})

test('r4: os 4 itens da placa KCB-B4A levam o código da placa e um aviso; sobram 5 pendentes; r3 não muda', () => {
  const ler = nome => JSON.parse(readFileSync(new URL(`../catalogo/${nome}`, import.meta.url), 'utf8')).revisoes[0]
  const r4 = ler('mrl-220v-7.5kw.r4.json')
  const item = tag => r4.itens.find(i => i.tag === tag)
  for (const tag of ['MCTC-KCB-B4A-F1', 'MCTC-KCB-B4A-F2', 'MCTC-KCB-B4A-F3', 'MCTC-KCB-B4A-OVP']) {
    assert.equal(item(tag).codigoPeca, 'VPB-156', tag)
    assert.equal(item(tag).endereco, 'N2-B', tag)
    assert.match(item(tag).aviso, /Vem montado na MCTC-KCB-B4A/)
    assert.equal(item(tag).descricao, ler('mrl-220v-7.5kw.r3.json').itens.find(i => i.tag === tag).descricao)
  }
  const pendentes = r4.itens.filter(i => i.etiqueta.familia === 'componente' && i.codigoPeca === null).map(i => i.tag).sort()
  assert.deepEqual(pendentes, ['CTRL', 'DRT-A', 'LIHS1', 'MCTC-PG-E', 'QFB4'])
  assert.equal(ler('mrl-220v-7.5kw.r3.json').itens.find(i => i.tag === 'MCTC-KCB-B4A-F1').codigoPeca, null)
})
