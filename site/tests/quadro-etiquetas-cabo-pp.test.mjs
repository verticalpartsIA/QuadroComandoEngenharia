import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido, progresso } from '../src/quadro/pedido.ts'
import { editarEtiqueta, montarEtiquetas, removerEtiqueta } from '../src/quadro/etiquetas.ts'
import { cabosZpl, etiquetaQuadroZpl, etiquetaZpl, fiosZpl, vaiNoRoloDeCabos } from '../src/quadro/zpl.ts'
import { dadosFolha } from '../src/quadro/folha.ts'

const r21 = JSON.parse(readFileSync(new URL('../catalogo/mrl-220v-7.5kw.r21.json', import.meta.url), 'utf8')).revisoes
const catalogo = validarCatalogo({ revisoes: r21 })
const dados = { numero: '001', cliente: 'Cliente X', obra: 'Obra Y', destino: 'Rua Z, 1', variante: { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 } }
const pedido = criarPedido(catalogo, { ...dados, paradas: 5 }, [])
const todas = montarEtiquetas(pedido, catalogo)
const cabos = todas.filter(e => e.familia === 'cabo')
const doItem = id => cabos.filter(e => e.itemId === id)

test('prumada e derivação por pavimento: um cabo PP por andar, com as medidas na última linha', () => {
  for (const [prumada, deriv] of [['portas', 'PPP'], ['displays', 'PPB']]) {
    assert.equal(doItem(`cabo-${prumada}-prumada-qc`).length, 1)
    assert.equal(doItem(`cabo-${prumada}-prumada-maquina`).length, 1)
    for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${prumada}-deriv-${lado}`).length, 5, deriv)
  }
  assert.deepEqual(doItem('cabo-portas-prumada-qc')[0].linhas, ['PPP · PORTAS', 'DE: QC KCB-B4A BA', 'PARA: PAVIMENTOS', '3 VIAS · 25 m', 'Pedido 001'])
  assert.deepEqual(doItem('cabo-displays-prumada-qc')[0].linhas.slice(0, 4), ['PPB · BOTOEIRAS', 'DE: QC KCB-B4A BB', 'PARA: PAVIMENTOS', '4 VIAS · 25 m'])
  const deriv = doItem('cabo-portas-deriv-qc').find(e => e.id.endsWith('#2A'))
  assert.deepEqual(deriv.linhas, ['2DS · PORTA', 'DE: PPP', 'PARA: CONTATO 2DS', '3 VIAS · 2,5 m', 'Pedido 001'])
  assert.deepEqual(doItem('cabo-displays-deriv-maquina').find(e => e.id.endsWith('#3A')).linhas.slice(0, 4), ['3HCB · BOTOEIRA', 'DE: CAIXA 3HCB', 'PARA: PPB', '4 VIAS · 2,5 m'])
})

test('vias de pavimento: 131 entra no último andar, 131B… ligam os contatos, 132 volta do primeiro', () => {
  const doBloco = bloco => todas.filter(e => e.bloco === bloco)
  assert.equal(doBloco('vias-portas').length, 3 + 3 * 5 * 2)
  assert.equal(doBloco('vias-displays').length, 4 + 4 * 5 * 2)
  const linhas = id => todas.find(e => e.id === id)?.linhas
  assert.deepEqual(linhas('via-prumada-porta-131-qc#A'), ['131', 'DE: BA 4', 'PARA: PPP'])
  assert.deepEqual(linhas('via-deriv-porta-entrada#5A'), ['131', 'DE: PPP', 'PARA: 5DS'])
  assert.deepEqual(linhas('via-deriv-porta-entrada#5B'), ['131', 'DE: 5DS', 'PARA: PPP'])
  assert.deepEqual(linhas('via-deriv-porta-saida#5A'), ['131B', 'DE: PPP', 'PARA: 5DS'])
  assert.deepEqual(linhas('via-deriv-porta-entrada#4A'), ['131B', 'DE: PPP', 'PARA: 4DS'])
  assert.deepEqual(linhas('via-deriv-porta-entrada#1A'), ['131E', 'DE: PPP', 'PARA: 1DS'])
  assert.deepEqual(linhas('via-deriv-porta-saida#1A'), ['132', 'DE: PPP', 'PARA: 1DS'])
  assert.deepEqual(linhas('via-deriv-display-mod-mais#2A'), ['MOD+', 'DE: PPB', 'PARA: 2HCB'])
  const dois = montarEtiquetas({ ...criarPedido(catalogo, { ...dados, paradas: 2 }, []) }, catalogo)
  const l2 = id => dois.find(e => e.id === id)?.linhas[0]
  assert.deepEqual([l2('via-deriv-porta-entrada#2A'), l2('via-deriv-porta-saida#2A'), l2('via-deriv-porta-entrada#1A'), l2('via-deriv-porta-saida#1A')], ['131', '131B', '131B', '132'])
  for (const e of [...doBloco('vias-portas'), ...doBloco('vias-displays')]) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('com 30 paradas todas as etiquetas de pavimento cabem', () => {
  const alto = montarEtiquetas(criarPedido(catalogo, { ...dados, paradas: 30 }, []), catalogo).filter(e => e.trecho)
  assert.deepEqual(alto.filter(e => etiquetaZpl(e, 0).excede).map(e => e.id), [])
})

test('cabos fixos saem uma vez em cada ponta', () => {
  for (const id of ['poco-DB', 'poco-DC']) assert.equal(doItem(`cabo-${id}`).length, 2, id)
})

test('pedido sem paradas não inventa cabos de pavimento', () => {
  const sem = montarEtiquetas(criarPedido(catalogo, dados, []), catalogo)
  assert.equal(sem.filter(e => /deriv/.test(e.itemId)).length, 0)
  assert.deepEqual(sem.find(e => e.itemId === 'cabo-portas-prumada-qc').linhas, ['PPP · PORTAS', 'DE: QC KCB-B4A BA', 'PARA: PAVIMENTOS', '3 VIAS', 'Pedido 001'])
  assert.equal(sem.filter(e => e.itemId === 'cabo-FLSU-maquina').length, 1)
})

test('paradas fora de 2 a 30 são recusadas', () => {
  for (const paradas of [0, 1, 31, 2.5, NaN]) assert.throws(() => criarPedido(catalogo, { ...dados, paradas }, []), /paradas/)
})

test('cabo vai no rolo 30 × 50 e pino do poço no 15 × 25, sem texto que não caiba', () => {
  const pinos = todas.filter(e => e.bloco === 'conectores-poco')
  assert.equal(pinos.length, 37)
  assert.ok(cabos.every(vaiNoRoloDeCabos) && !pinos.some(vaiNoRoloDeCabos))
  assert.deepEqual([...cabos, ...pinos].filter(e => etiquetaZpl(e, 0).excede).map(e => e.id), [])
  assert.ok(cabosZpl(cabos).includes('^PW1212^LL360'))
  assert.ok(fiosZpl(pinos).includes('^PW1236^LL180'))
})

test('editar uma prumada mantém as medidas; remover tira o item', () => {
  const editado = montarEtiquetas(editarEtiqueta(pedido, 'cabo-portas-prumada-qc', ['PRUMADA', 'DE: QC']), catalogo).filter(e => e.itemId === 'cabo-portas-prumada-qc')
  assert.deepEqual(editado[0].linhas, ['PRUMADA', 'DE: QC', '3 VIAS · 25 m', 'Pedido 001'])
  assert.equal(montarEtiquetas(removerEtiqueta(pedido, 'cabo-portas-prumada-qc'), catalogo).filter(e => e.itemId === 'cabo-portas-prumada-qc').length, 0)
})

test('cabos e pinos do poço ficam só nas etiquetas: fora do progresso e da folha', () => {
  const campo = r21[0].itens.filter(i => i.soEtiqueta)
  assert.equal(campo.length, 368)
  assert.equal(progresso(pedido).total, r21[0].itens.length - 368)
  const folha = JSON.stringify(dadosFolha(pedido, catalogo))
  assert.ok(!folha.includes('CABO portas-prumada') && !folha.includes('Poço DA:1'))
})

test('r21: cabos agrupados nos quatro endereços, na ordem da obra', () => {
  for (const id of ['portas-prumada-qc', 'portas-deriv-qc', 'displays-prumada-maquina']) assert.ok(doItem(`cabo-${id}`).length >= 1, id)
  for (const id of ['motor', 'encoder', 'freio1', 'freio2', 'sinais', 'limitador-chave', 'limitador-bobinas', 'ULS1', 'DLS1']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.deepEqual([...new Set(cabos.map(e => e.bloco))], ['cabos-1-ultima-altura', 'cabos-2-caixa-de-corrida', 'cabos-3-poco', 'cabos-4-cabina'])
  const quantos = bloco => cabos.filter(e => e.bloco === bloco).length
  assert.deepEqual(['cabos-1-ultima-altura', 'cabos-2-caixa-de-corrida', 'cabos-3-poco', 'cabos-4-cabina'].map(quantos), [21, 46, 6, 28])
})

test('DA 122A e 123 pedem conferência', () => {
  assert.deepEqual(todas.filter(e => /^poco-da-/.test(e.itemId) && e.aviso).map(e => e.itemId), ['poco-da-3', 'poco-da-5'])
})

test('etiqueta do quadro leva cliente, obra, tensão, potência e paradas, dentro da etiqueta em qualquer tamanho', () => {
  for (const lado of [40, 100, 150]) {
    const zpl = etiquetaQuadroZpl({ ...dados, tensao: 220, potenciaKw: 7.5, paradas: 5 }, { larguraMm: lado, alturaMm: lado })
    for (const texto of ['CLIENTE: Cliente X', 'OBRA: Obra Y', '220 V · 7,5 kW', '5 PARADAS']) assert.ok(zpl.includes(texto), texto)
    const campos = [...zpl.matchAll(/\^FO\d+,(\d+)\^A0N,(\d+),/g)].map(m => ({ y: +m[1], h: +m[2] }))
    campos.forEach((c, i) => assert.ok(c.y + c.h <= (campos[i + 1]?.y ?? lado * 12), `sobreposição em ${lado} mm, campo ${i}`))
  }
})

test('freio: cada ponta do cabo e de cada via traz o de/para do seu lado', () => {
  assert.deepEqual(doItem('cabo-freio1-qc')[0].linhas.slice(0, 3), ['BK1 · FREIO 1', 'DE: KCB-B4A MT', 'PARA: BOBINA BK1'])
  assert.deepEqual(doItem('cabo-freio1-maquina')[0].linhas.slice(0, 3), ['BK1 · FREIO 1', 'DE: BOBINA BK1', 'PARA: QC KCB-B4A MT'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-mt-5-qc').linhas, ['ZQ1+', 'DE: MT 5', 'PARA: BK1+'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-mt-5-maquina').linhas, ['ZQ1+', 'DE: BK1+', 'PARA: MT 5'])
  const vias = todas.filter(e => e.bloco === 'vias-maquina')
  assert.equal(vias.length, 62)
  assert.deepEqual(vias.slice(0, 2).map(e => e.linhas), [['U', 'DE: QC U', 'PARA: MÁQ. U'], ['U', 'DE: MÁQ. U', 'PARA: QC U']])
  for (const e of vias) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('fim de curso: um cabo até a caixa do poço, duas derivações e as vias da série', () => {
  for (const id of ['FLSU', 'FLSD', 'poco-DA']) assert.equal(doItem(`cabo-${id}`).length, 0, id)
  for (const id of ['poco-DA-qc', 'poco-DA-maquina', 'FLSU-maquina', 'FLSD-maquina']) assert.equal(doItem(`cabo-${id}`).length, 1, id)
  const vias = todas.filter(e => e.itemId.startsWith('via-poco-'))
  assert.equal(vias.length, 18)
  const linhas = id => todas.find(e => e.itemId === id)?.linhas
  assert.deepEqual(linhas('via-poco-121-qc'), ['121', 'DE: BA 3', 'PARA: FLSU'])
  assert.deepEqual(linhas('via-poco-119-maquina'), ['119', 'DE: DA 1', 'PARA: FLSD'])
  assert.deepEqual(linhas('via-poco-pe-flsu-maquina'), ['PE', 'DE: FLSU', 'PARA: BA 1'])
  assert.equal(linhas('via-poco-pe-flsu-qc'), undefined)
  for (const e of vias) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('cabo de manobra: três conectores nas duas pontas e as vias pino a pino', () => {
  for (const q of ['AA', 'AB', 'AC']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-manobra-${q}-${lado}`).length, 1, q)
  const vias = todas.filter(e => e.bloco === 'vias-manobra')
  assert.equal(vias.length, 52)
  for (const e of vias) assert.equal(e.linhas[1].slice(-2).trim(), e.linhas[2].slice(-2).trim(), e.id)
  assert.deepEqual(todas.find(e => e.itemId === 'via-manobra-ab-5-qc').linhas, ['CAN+', 'DE: AB 5', 'PARA: CB 5'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-manobra-aa-1-maquina').linhas, ['207', 'DE: CA 1', 'PARA: AA 1'])
  assert.deepEqual(vias.filter(e => e.aviso).map(e => e.linhas[0]), ['SGC2', 'SGC2', 'SGC1', 'SGC1'])
  for (const e of vias) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('porta da cabina: operador, barreira e GS1 nas duas pontas, com as vias', () => {
  for (const id of ['porta-forca', 'porta-sinais', 'barreira', 'GS1']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  const vias = todas.filter(e => e.bloco === 'vias-cabina')
  assert.equal(vias.length, 68)
  assert.deepEqual(todas.find(e => e.itemId === 'via-cab-barreira-10-qc').linhas, ['HX1', 'DE: EDP1 10', 'PARA: BARR. EDP'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-cab-gs1-2-maquina').linhas, ['130', 'DE: CONTATO 2', 'PARA: CX GS1 2'])
  for (const e of vias) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('segurança e sensores: cabos nas duas pontas, fios dos sensores só na caixa, sem SUP nem régua', () => {
  for (const id of ['SOS', 'DZU', 'DZD', 'FL1', 'FL2', 'pesagem']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.deepEqual(cabos.filter(e => /SUP|MSC|alarme/.test(e.itemId)).map(e => e.itemId), [])
  assert.equal(todas.filter(e => e.itemId.startsWith('via-cab-sl-')).length, 0)
  const linhas = id => todas.find(e => e.itemId === id)?.linhas
  assert.deepEqual(linhas('via-cab-dzu-branco-qc'), ['HX9', 'DE: DZ 3', 'PARA: DZU BCO.'])
  assert.equal(linhas('via-cab-dzu-branco-maquina'), undefined)
  assert.deepEqual(linhas('via-cab-sos-pe-maquina'), ['PE', 'DE: CHAVE SOS', 'PARA: CX TOPO'])
  assert.deepEqual(linhas('via-cab-wt1-3-qc'), ['HX8', 'DE: WT1 3', 'PARA: PES. LW0'])
})

test('cabina e teto: ventilador, luz, botoeiras e interfone; itens integrados na caixa não têm cabo', () => {
  for (const id of ['ventilador', 'luz', 'COB1', 'COB2']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.deepEqual(cabos.filter(e => /inspecao-teto|TES|tomada-teto|bateria|luz-emergencia|interfone-teto|alarme/.test(e.itemId)).map(e => e.itemId), [])
  const linhas = id => todas.find(e => e.itemId === id)?.linhas
  assert.deepEqual(linhas('via-cab-vent-7-qc'), ['509', 'DE: FAN 7', 'PARA: VENT. 1'])
  assert.deepEqual(linhas('via-cab-luz-510-maquina'), ['510', 'DE: LUZ CAB.', 'PARA: BORNE 510'])
})

test('última altura: resistor, alimentação, luz do poço e interfone por ponta', () => {
  for (const id of ['DBR', 'luz-poco', 'interfone']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.equal(doItem('cabo-entrada-qc').length, 1)
  assert.deepEqual(cabos.filter(e => /luz-prumada|cabo-entrada-maquina/.test(e.itemId)).map(e => e.itemId), [])
  const linhas = id => todas.find(e => e.itemId === id)?.linhas
  assert.deepEqual(linhas('via-ua-xa-r-qc'), ['R', 'DE: XA R', 'PARA: OBRA'])
  assert.equal(linhas('via-ua-xa-r-maquina'), undefined)
  assert.deepEqual(linhas('via-ua-int-bgnd-maquina'), ['BGND', 'DE: PORT BGND', 'PARA: DRT BGND'])
  for (const e of todas.filter(e => e.itemId.startsWith('via-ua-'))) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('poço: polia, amortecedores, manete e segundos micros por ponta', () => {
  for (const id of ['GTS', 'BFS1', 'BFS2', 'ULS2', 'DLS2']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.equal(cabos.filter(e => /RSW|PES2|botoeira-poco/.test(e.itemId)).length, 0)
  const linhas = id => todas.find(e => e.itemId === id)?.linhas
  assert.deepEqual(linhas('via-pit-bfs1-1-qc'), ['118B', 'DE: PT2 2', 'PARA: BFS1 1'])
  assert.deepEqual(linhas('via-pit-bfs1-2-qc'), ['SÉRIE', 'DE: EMENDA', 'PARA: BFS1 2'])
  assert.deepEqual(linhas('via-pit-uls2-4-maquina'), ['ULS2', 'DE: ULS2', 'PARA: KCB BD 4'])
  const vias = todas.filter(e => e.itemId.startsWith('via-pit-'))
  assert.equal(vias.length, 26)
  for (const e of vias) assert.equal(etiquetaZpl(e, 0).excede, false, e.id)
})

test('cabos 30 × 50: nome curto, vias e metros por cabo; o que depende das paradas não aparece sem elas', () => {
  // Linhas: nome, de, para, medida (se houver) e Pedido.
  const medida = (lista, id) => { const l = lista.find(e => e.itemId === id).linhas; return l.length > 4 ? l[3] : null }
  const casos = { 'cabo-motor-qc': '4 VIAS · 7 m', 'cabo-freio2-maquina': '2 VIAS · 7 m', 'cabo-sinais-qc': '6 VIAS · 7 m', 'cabo-limitador-chave-qc': '3 VIAS · 7 m', 'cabo-ULS1-qc': '2 VIAS · 7 m', 'cabo-DLS1-qc': '2 VIAS · 25 m',
    'cabo-poco-DA-qc': '6 VIAS · 25 m', 'cabo-poco-DB': '25 m', 'cabo-poco-DC': '25 m', 'cabo-FLSU-maquina': '2 VIAS + PE · 2,5 m', 'cabo-GTS-qc': '3 VIAS · 6 m', 'cabo-BFS2-maquina': '3 VIAS · 6 m', 'cabo-GS1-qc': '2 VIAS · 3 m',
    'cabo-pesagem-qc': '7 m', 'cabo-ventilador-qc': '4 m', 'cabo-DBR-qc': '4 m', 'cabo-interfone-qc': '5 m', 'cabo-manobra-AA-qc': '30 m', 'cabo-encoder-qc': null, 'cabo-luz-poco-qc': null }
  for (const [id, esperada] of Object.entries(casos)) assert.equal(medida(cabos, id), esperada, id)
  const sem = montarEtiquetas(criarPedido(catalogo, dados, []), catalogo).filter(e => e.familia === 'cabo')
  assert.equal(medida(sem, 'cabo-DLS1-qc'), '2 VIAS')
  assert.equal(medida(sem, 'cabo-poco-DB'), null)
  assert.equal(medida(sem, 'cabo-manobra-AA-qc'), null)
  assert.equal(medida(sem, 'cabo-motor-qc'), '4 VIAS · 7 m')
})
