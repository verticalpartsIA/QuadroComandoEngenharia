import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validarCatalogo } from '../src/quadro/catalogo.ts'
import { criarPedido, progresso } from '../src/quadro/pedido.ts'
import { editarEtiqueta, montarEtiquetas, removerEtiqueta } from '../src/quadro/etiquetas.ts'
import { cabosZpl, etiquetaQuadroZpl, etiquetaZpl, fiosZpl, vaiNoRoloDeCabos } from '../src/quadro/zpl.ts'
import { dadosFolha } from '../src/quadro/folha.ts'

const r13 = JSON.parse(readFileSync(new URL('../catalogo/mrl-220v-7.5kw.r13.json', import.meta.url), 'utf8')).revisoes
const catalogo = validarCatalogo({ revisoes: r13 })
const dados = { numero: '001', cliente: 'Cliente X', obra: 'Obra Y', destino: 'Rua Z, 1', variante: { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 } }
const pedido = criarPedido(catalogo, { ...dados, paradas: 5 }, [])
const todas = montarEtiquetas(pedido, catalogo)
const cabos = todas.filter(e => e.familia === 'cabo')
const doItem = id => cabos.filter(e => e.itemId === id)

test('cabos de pavimento: um par de etiquetas (duas pontas) por parada', () => {
  for (const id of ['cabo-trinco', 'cabo-botoeira']) assert.equal(doItem(id).length, 10, id)
  assert.deepEqual(doItem('cabo-trinco')[4].linhas, ['TRINCO · PAVIMENTO 3', 'PP 3 × 0,75 mm²', 'DE: QUADRO BA', 'PARA: PORTA 3DS', 'Pedido 001'])
})

test('cabos fixos saem uma vez em cada ponta', () => {
  for (const id of ['ULS2', 'DLS2', 'poco-DB', 'poco-DC']) assert.equal(doItem(`cabo-${id}`).length, 2, id)
})

test('pedido sem paradas não inventa cabos de pavimento', () => {
  const sem = montarEtiquetas(criarPedido(catalogo, dados, []), catalogo)
  assert.equal(sem.filter(e => e.itemId === 'cabo-trinco').length, 0)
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

test('editar um cabo de pavimento mantém o número de cada andar; remover tira o item', () => {
  const editado = montarEtiquetas(editarEtiqueta(pedido, 'cabo-trinco', ['PORTA {n}']), catalogo).filter(e => e.itemId === 'cabo-trinco')
  assert.deepEqual([editado[0].linhas[0], editado[9].linhas[0]], ['PORTA 1', 'PORTA 5'])
  assert.equal(montarEtiquetas(removerEtiqueta(pedido, 'cabo-trinco'), catalogo).filter(e => e.itemId === 'cabo-trinco').length, 0)
})

test('cabos e pinos do poço ficam só nas etiquetas: fora do progresso e da folha', () => {
  const campo = r13[0].itens.filter(i => i.soEtiqueta)
  assert.equal(campo.length, 170)
  assert.equal(progresso(pedido).total, r13[0].itens.length - 170)
  const folha = JSON.stringify(dadosFolha(pedido, catalogo))
  assert.ok(!folha.includes('CABO trinco') && !folha.includes('Poço DA:1'))
})

test('r13: cabos agrupados nos quatro endereços, na ordem da obra', () => {
  for (const id of ['DBR', 'manobra-AA', 'trinco', 'GTS', 'barreira', 'inspecao-teto', 'MSC']) assert.ok(doItem(`cabo-${id}`).length >= 2, id)
  for (const id of ['motor', 'encoder', 'freio1', 'freio2', 'sinais', 'limitador-chave', 'limitador-bobinas', 'ULS1', 'DLS1']) for (const lado of ['qc', 'maquina']) assert.equal(doItem(`cabo-${id}-${lado}`).length, 1, id)
  assert.deepEqual([...new Set(cabos.map(e => e.bloco))], ['cabos-1-ultima-altura', 'cabos-2-caixa-de-corrida', 'cabos-3-poco', 'cabos-4-cabina'])
  const quantos = bloco => cabos.filter(e => e.bloco === bloco).length
  assert.deepEqual(['cabos-1-ultima-altura', 'cabos-2-caixa-de-corrida', 'cabos-3-poco', 'cabos-4-cabina'].map(quantos), [22, 44, 12, 46])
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
  assert.deepEqual(doItem('cabo-freio1-qc')[0].linhas.slice(0, 3), ['FREIO 1', 'DE: KCB-B4A MT', 'PARA: BOBINA BK1'])
  assert.deepEqual(doItem('cabo-freio1-maquina')[0].linhas.slice(0, 3), ['FREIO 1', 'DE: BOBINA BK1', 'PARA: QC KCB-B4A MT'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-mt-5-qc').linhas, ['ZQ1+', 'DE: MT 5', 'PARA: BK1+'])
  assert.deepEqual(todas.find(e => e.itemId === 'via-mt-5-maquina').linhas, ['ZQ1+', 'DE: BK1+', 'PARA: MT 5'])
  const vias = todas.filter(e => e.bloco === 'vias-maquina')
  assert.equal(vias.length, 42)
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
