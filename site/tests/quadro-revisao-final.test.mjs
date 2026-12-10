import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SEM_LISTA, acharRevisao } from '../src/quadro/catalogo.ts'
import { criarStore, pedidoGravado } from '../src/quadro/store.ts'
import { CSS_ETIQUETAS, etiquetaQuadroZpl, etiquetaZpl, paginasHtml } from '../src/quadro/zpl.ts'
import { conferirArquivoDaRevisao } from '../tools/build-catalogo.ts'

const fio = (extra = {}) => ({
  id: 'f#A', itemId: 'f', familia: 'fio', bloco: 'b', linhas: ['KY4:12', 'KCB-B4A', 'KY4:12'],
  pontaA: { borne: 'KY4:12', componente: 'KCB-B4A' }, pontaB: { borne: 'X', componente: 'Y' }, pendente: false, excede: false, editada: false, ...extra
})
const comp = linhas => ({ id: 'c#1', itemId: 'c', familia: 'componente', bloco: 'b', linhas, pendente: false, excede: false, editada: false })
const fds = zpl => [...zpl.matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1])

test('C1: o checklist reabre com o pedido que está gravado, não com o objeto antigo', () => {
  const store = criarStore(null)
  const antigo = { id: 'p1', numero: 'A', itens: [] }
  const novo = { ...antigo, itens: [{ itemId: 'x', feito: true }] }
  store.salvar(novo)
  assert.deepEqual(pedidoGravado(store, antigo), novo)
  assert.equal(pedidoGravado(criarStore(null), antigo), antigo)
})

test('I1: etiqueta de fio editada imprime o texto editado (ZPL e plano B)', () => {
  const editada = fio({ editada: true, linhas: ['KY9:99', 'NOVO-COMP', 'KY9:99'] })
  const textos = fds(etiquetaZpl(editada, 0).zpl)
  assert.equal(textos.filter(t => t === 'KY9:99').length, 2)
  assert.ok(textos.includes('NOVO-COMP') && !textos.includes('KY4:12'))
  const html = paginasHtml([editada])
  assert.ok(html.includes('KY9:99') && html.includes('NOVO-COMP') && !html.includes('KY4:12'))
})

test('I2/I3: o plano B reduz a fonte como o ZPL e não depende de estilo embutido (CSP style-src self)', () => {
  const html = paginasHtml([comp(['MCTC-KCB-B4A-OVP-EXTRA-GRANDE-DEMAIS', 'PLACA'])])
  assert.ok(!html.includes('<style') && !/ style=/.test(html), 'estilo embutido é bloqueado pelo CSP')
  assert.ok(html.includes('href="/etiquetas-impressao.css"'))
  const classe = html.match(/<b class="(fs\d+)"/)?.[1]
  assert.ok(classe, 'tag sem classe de fonte')
  assert.ok(Number(classe.slice(2)) < 50, 'tag longa deve encolher abaixo de 5 mm')
  assert.ok(CSS_ETIQUETAS.includes(`.${classe} {`) && CSS_ETIQUETAS.includes('@page { size: 103mm 15mm }'))
})

test('I3: o CSS publicado é exatamente o que o plano B referencia', () => {
  assert.equal(readFileSync(new URL('../public/etiquetas-impressao.css', import.meta.url), 'utf8'), CSS_ETIQUETAS)
})

test('I5: etiqueta do quadro personalizada cabe na altura e nunca passa de 2 mm', () => {
  const d = { numero: 'DEMO-001', cliente: 'Cliente', obra: 'Obra', destino: 'Rua Exemplo, 100', tensao: 220, potenciaKw: 7.5 }
  for (const [w, h] of [[100, 50], [60, 60], [150, 150], [100, 100]]) {
    const zpl = etiquetaQuadroZpl(d, { larguraMm: w, alturaMm: h })
    const altura = h * 12
    for (const m of zpl.matchAll(/\^FO\d+,(\d+)\^A0N,(\d+),/g)) {
      assert.ok(Number(m[1]) + Number(m[2]) <= altura, `${w}x${h}: campo em y=${m[1]} altura ${m[2]} passa de ${altura}`)
      assert.ok(Number(m[2]) >= 24, `${w}x${h}: fonte ${m[2]} abaixo de 2 mm`)
    }
  }
  assert.ok(etiquetaQuadroZpl(d, { larguraMm: -5, alturaMm: 5 }).includes('^PW480'), 'mínimo de 40 mm')
})

test('I6: revisão que sumiu do catálogo diz isso, em vez de "sem lista de peças"', () => {
  const v = { casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }
  const catalogo = { revisoes: [{ variante: v, chave: 'k', revisao: 2, itens: [] }] }
  assert.throws(() => acharRevisao(catalogo, v, 1), e => /revisão 1/.test(e.message) && e.message !== SEM_LISTA)
  assert.throws(() => acharRevisao({ revisoes: [] }, v), { message: SEM_LISTA })
})

test('I6: npm run catalogo não reescreve uma revisão já existente com conteúdo diferente', () => {
  assert.doesNotThrow(() => conferirArquivoDaRevisao(null, '{"a":1}', 'k.r1.json'))
  assert.doesNotThrow(() => conferirArquivoDaRevisao('{"a":1}', '{"a":1}', 'k.r1.json'))
  assert.throws(() => conferirArquivoDaRevisao('{"a":1}', '{"a":2}', 'k.r1.json'), /k\.r1\.json.*nova revisão/s)
})
