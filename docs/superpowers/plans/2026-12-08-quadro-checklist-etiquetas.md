# Checklist de montagem do quadro, etiquetas e folha A4: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar à Engenharia uma área "Quadros" dentro da Bancada Digital que cadastra o pedido por entrevista, gera o checklist do quadro 7,5 kW / 220 V / MRL, imprime etiquetas Zebra 25×15 mm (e a etiqueta grande do quadro) e a folha A4 final assinada, e aprende com as observações.

**Architecture:** Núcleo de regras em TypeScript puro (`site/src/quadro/*.ts`, sem React, testado com `node --test`), catálogo em arquivos JSON versionados (`site/catalogo/`), persistência local no navegador atrás de uma interface `QuadroStore` (o banco compartilhado vem com o login, plano futuro), telas React novas sob `site/src/quadro/telas/` ligadas à Bancada por um único ponto em `main.tsx`.

**Tech Stack:** React 18, TypeScript 5.9 (`strict`), Vite 5, `node --test` rodando `.ts` direto (Node 24 local; a Hostinger só executa `npm run build`, em Node 22), `qrcode` já instalado. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-08-quadro-checklist-etiquetas-design.md` (seções 7.1 a 7.9, 9, 10.1, 12). Executores leem as duas.

## Global Constraints

- Local de trabalho: `C:\dev\SitesProjetos\QuadroComandoEngenharia-deploy-2a25195`, branch `claude/quadro-checklist-etiquetas`. Commits só locais; **push e PR só quando o Gelson pedir**.
- Não alterar o comportamento existente da Bancada (`demo.ts`, `board.tsx`, `order.tsx`, SQL). Só `main.tsx` ganha um ponto de entrada (Task 12).
- Módulos puros em `src/quadro/*.ts` importam uns aos outros com extensão `.ts` e `import type` para tipos (o Node executa `.ts` sem transpilar). Sem `enum`, sem parameter properties.
- Etiqueta Zebra: **25 × 15 mm, 4 por linha**, ZT230 a 300 dpi com **12 pontos/mm**: etiqueta = 300 × 180 pontos, intervalo = 12 pontos, linha = `^PW1236`, `^LL180`.
- Texto das etiquetas de fio em **bandeira**: borne na vertical nas duas extremidades, nome do outro lado no miolo (`KY4:12 | KCB-B4A | KY4:12`); botoeira de inspeção recebe `CIS1:1`.
- Etiqueta do quadro: pedido, destino, tensão e potência; **150×150 mm ou 100×100 mm, parametrizável** (qualquer largura e altura em mm).
- Variantes: casa de máquinas (MR/MRL), tensão 220/380/440 V, potência 7,5/15/30 kW ou personalizada. Só variantes com catálogo geram checklist; personalizada é bloqueada com aviso.
- Para 7,5 kW / 220 V / MRL o diagrama é o **ZL 19061867**. Códigos de peça (VPMP) vêm da lista de materiais em CSV, sempre com campo observação.
- Código de peça pendente imprime a marca `PENDENTE` em checklist e etiquetas e **bloqueia só a folha final**. Bloco de autotuning e procedimentos sai `PENDENTE` até haver texto aprovado.
- Sem login em desenvolvimento. O site publicado usa **só dados fictícios**; nenhum cliente ou obra reais.
- Textos de interface e documentação em português do Brasil, **sem citar outras empresas ou produtos**.
- Visual: direção **B** (claro, azul-petróleo `#0b3a53`, cartões arredondados, etapas na lateral, selos "Feito" e "Falta", anel de progresso, aviso do que a bancada anotou).

## Review Focus

1. **Texto longo demais para a etiqueta** (tag ou descrição que não cabe em 25×15 mm): nunca cortar em silêncio; reduzir a fonte até o mínimo e, se ainda não couber, marcar a etiqueta com `excede: true` e mostrar aviso. Teste na Task 8.
2. **Pedido repetido ou incompleto** (número duplicado, cliente ou obra vazios, variante sem catálogo): recusar com mensagem clara, sem gravar nada. Teste na Task 5.
3. **Código de peça pendente na folha final:** a folha não imprime e lista o que falta. Teste na Task 14.
4. **Impressora ausente ou Browser Print fechado:** mensagem clara, oferta do plano B (diálogo do navegador) e a seleção de etiquetas preservada. Teste na Task 9.
5. **Nova revisão do catálogo com pedido em andamento:** o pedido continua com a revisão com que nasceu. Teste na Task 10.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `site/src/quadro/tipos.ts` | Tipos do domínio (variante, item, revisão, pedido, etiqueta). Só tipos. |
| `site/src/quadro/catalogo.ts` | Validar e carregar catálogo; achar a revisão de uma variante. |
| `site/src/quadro/pedido.ts` | Criar pedido, gerar checklist, marcar, observar, pendências. |
| `site/src/quadro/etiquetas.ts` | Montar, selecionar, editar e remover etiquetas. |
| `site/src/quadro/zpl.ts` | Gerar ZPL (linha de 4 e etiqueta do quadro) e HTML do plano B. |
| `site/src/quadro/impressao.ts` | Falar com o Browser Print e com o diálogo do navegador. |
| `site/src/quadro/aprendizado.ts` | Observações, avisos e promoção de revisão. |
| `site/src/quadro/cabos.ts` | Calculadora de cabos (porta da conta do hub). |
| `site/src/quadro/store.ts` | `QuadroStore` sobre `localStorage`, com reserva em memória. |
| `site/src/quadro/textos.ts` | Texto de autotuning e procedimentos (`null` = pendente). |
| `site/src/quadro/catalogo-embutido.ts` | Lê `site/catalogo/*.json` com `import.meta.glob` (sem teste). |
| `site/src/quadro/app.tsx`, `telas/*.tsx`, `tema.css` | Interface. |
| `site/tools/parts-list.ts`, `site/tools/build-catalogo.ts` | Scripts de catálogo. |
| `site/catalogo/` | `*.json` por variante e revisão, `mapa-tag-codigo.json`, `relatorio-pendencias.md`. |
| `site/tests/quadro-*.test.mjs`, `site/tests/fixtures/` | Testes e catálogo fictício de teste. |

---

### Task 1: Base do módulo e tipos

**Files:**
- Modify: `site/tsconfig.json` (adicionar `"allowImportingTsExtensions": true`, `"noEmit": true`), `.gitignore` (linha `.superpowers/`)
- Create: `site/src/quadro/tipos.ts`, `site/tests/fixtures/catalogo-teste.json`, `site/tests/quadro-tipos.test.mjs`

**Interfaces:**
- Produces (`tipos.ts`, todos `export type`):
  - `Variante = { casaMaquinas: boolean; tensao: 220 | 380 | 440; potenciaKw: number }`
  - `FamiliaEtiqueta = 'componente' | 'fio' | 'quadro'`
  - `EtiquetaCatalogo = { familia: 'componente'; linhas: string[] } | { familia: 'fio'; pontaA: { borne: string; componente: string }; pontaB: { borne: string; componente: string } } | { familia: 'quadro' }`
  - `ItemCatalogo = { id: string; tag: string; descricao: string; bloco: string; local: string; codigoPeca: string | null; quantidade: number; tipo: 'fixo' | 'variavel'; folhaEsquema: string | null; fonte: 'zl' | 'jh' | 'csv'; conferidoPor: string | null; conferidoEm: string | null; etiqueta: EtiquetaCatalogo }`
  - `Revisao = { chave: string; variante: Variante; revisao: number; diagrama: 'ZL' | 'JH'; publicadaEm: string; itens: ItemCatalogo[] }`
  - `Catalogo = { revisoes: Revisao[] }`
  - `ItemPedido = { itemId: string; feito: boolean; feitoEm: string | null; observacao: string; etiquetaEditada: { linhas: string[] | null; removida: boolean } }`
  - `Pedido = { id: string; numero: string; cliente: string; obra: string; destino: string; variante: Variante; revisao: number; chave: string; criadoEm: string; itens: ItemPedido[]; observacaoGeral: string; demo: boolean }`
  - `Etiqueta = { id: string; itemId: string; familia: FamiliaEtiqueta; bloco: string; linhas: string[]; pontaA?: { borne: string; componente: string }; pontaB?: { borne: string; componente: string }; pendente: boolean; excede: boolean; editada: boolean }`

- [ ] **Step 1:** Escrever `quadro-tipos.test.mjs`: carregar `fixtures/catalogo-teste.json` (6 itens fictícios em 2 blocos, um com `codigoPeca: null`, um fio em bandeira `KY4:12`/`KCB-B4A` e outro `CIS1:1`) e afirmar que `revisoes.length === 1`, `revisoes[0].variante` é `{ casaMaquinas: false, tensao: 220, potenciaKw: 7.5 }` e `diagrama === 'ZL'`.
- [ ] **Step 2:** Rodar `cd site && node --test tests/quadro-tipos.test.mjs`. Esperado: FAIL (fixture ausente).
- [ ] **Step 3:** Criar `tipos.ts`, a fixture e as mudanças de `tsconfig.json` e `.gitignore`.
- [ ] **Step 4:** Rodar o teste e `npm run build`. Esperado: PASS e build verde.
- [ ] **Step 5:** `git add -A && git commit -m "feat(quadro): tipos do domínio e fixture de catálogo"` (inclui o desenho e este plano em `docs/superpowers/`).

---

### Task 2: Catálogo: validar, carregar, achar revisão

**Files:** Create `site/src/quadro/catalogo.ts`, `site/tests/quadro-catalogo.test.mjs`

**Interfaces:**
- Consumes: tipos da Task 1.
- Produces:
  - `validarCatalogo(dados: unknown): Catalogo` (lança `Error` em português se: `id` ou `tag` repetido na mesma revisão, `quantidade <= 0`, `bloco` vazio, variante inválida)
  - `chaveVariante(v: Variante): string` (ex.: `mrl-220v-7.5kw`; com casa de máquinas, `mr-…`)
  - `acharRevisao(c: Catalogo, v: Variante, revisao?: number): Revisao` (sem `revisao`, a maior; lança `Error('Esta variante ainda não tem lista de peças. Peça à Engenharia para montá-la a partir da variante mais próxima.')`)
  - `variantesDisponiveis(c: Catalogo): Variante[]`

- [ ] **Step 1:** Testes: `validarCatalogo` aceita a fixture; rejeita `tag` duplicada (`/tag repetida/`); rejeita `quantidade: 0`; `acharRevisao` sem revisão devolve a maior (crie uma revisão 2 no teste); variante 15 kW lança a mensagem acima; `chaveVariante({casaMaquinas:false,tensao:220,potenciaKw:7.5}) === 'mrl-220v-7.5kw'`.
- [ ] **Step 2:** Rodar `node --test tests/quadro-catalogo.test.mjs`. Esperado: FAIL.
- [ ] **Step 3:** Implementar em `catalogo.ts`.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): validação e busca de revisão do catálogo`.

---

### Task 3: Leitor da Parts list do ZL

**Files:** Create `site/tools/parts-list.ts`, `site/tests/quadro-parts-list.test.mjs`, `site/tests/fixtures/zl-parts-list.txt` (trecho real das folhas /3.a, saída de `pdftotext -layout`)

**Interfaces:**
- Produces: `lerPartsList(texto: string): { tag: string; local: string; significado: string; posicao: string }[]` (ignora cabeçalhos, rodapés e as colunas duplicadas; `posicao` no formato `/10.6:D`)

- [ ] **Step 1:** Teste com o trecho em fixture: contém `{ tag: 'QFB1', local: 'Control cabinat', significado: 'Safety circuit breaker', posicao: '/10.6:D' }` e `{ tag: 'SW', significado: 'Run contactor', posicao: '/17.2:D' }`; nenhuma linha com tag vazia; linhas de carimbo (`Drawing number`, `Version`) não viram item.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar com expressão regular sobre a linha compactada em colunas (`Mark | Location | Meaning | posição`). O PDF mistura duas colunas na mesma linha: tratar cada metade separadamente.
- [ ] **Step 4:** Rodar. Esperado: PASS. Rodar também, à mão, `pdftotext -layout <ZL.pdf>` e conferir que o número de tags lido é plausível (anotar no commit).
- [ ] **Step 5:** Commit `feat(quadro): leitor da Parts list do ZL`.

---

### Task 4: Montador de catálogo e relatório de pendências

**Files:** Create `site/tools/build-catalogo.ts`, `site/catalogo/mapa-tag-codigo.json` (vazio `{}` no início), `site/catalogo/fontes/zl-parts-list.json`, `site/tests/quadro-build-catalogo.test.mjs`

**Interfaces:**
- Consumes: `lerPartsList` (Task 3), `validarCatalogo` (Task 2).
- Produces:
  - `lerListaMateriais(csv: string, variante: string): { codigo: string; descricao: string; quantidade: number; tipo: 'fixo' | 'variavel' }[]` (CSV em cp1252, separador `;`, seções por título de variante, ex.: `QUADRO DE COMANDO NICE3000 MRL 7,5KW/220V …`)
  - `montarRevisao(opts: { variante: Variante; materiais: …; partes: …; mapa: Record<string, string>; revisao: number }): { revisao: Revisao; pendencias: string[] }`
  - `npm run catalogo` grava `site/catalogo/mrl-220v-7.5kw.r1.json` e `site/catalogo/relatorio-pendencias.md`

Regra: um item sai do CSV com seu `codigoPeca`; um item sai da Parts list com sua `tag`. `mapa-tag-codigo.json` liga os dois (preenchido pela Engenharia). Item sem par fica com o campo faltante `null` e entra em `pendencias`. `conferidoPor` começa `null`.

- [ ] **Step 1:** Testes com fixtures pequenas: item do CSV sem mapa vira item com `tag` igual ao código e uma pendência `tag sem mapa: VPMP-504`; com mapa `{ "QFB1": "VPMP-xxx" }` o item sai completo; `lerListaMateriais` lê `FIXO` e `VARIÁVEL` e converte `1,5` em `1.5`; a revisão montada passa em `validarCatalogo`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar e registrar o script `"catalogo": "node tools/build-catalogo.ts"` em `package.json`.
- [ ] **Step 4:** Rodar os testes. Depois rodar `npm run catalogo` com o CSV de `C:\dev\SitesProjetos\OpenECraft\CSV\` e o texto do ZL.
- [ ] **Step 5:** Commit `feat(quadro): montador de catálogo e relatório`.
- [ ] **GATE (humano):** entregar `relatorio-pendencias.md` ao Gelson para conferência item a item. As Tasks 5 a 14 usam só a fixture; o catálogo real só entra em `catalogo-embutido.ts` (Task 12) depois da conferência.

---

### Task 5: Pedido, checklist e pendências

**Files:** Create `site/src/quadro/pedido.ts`, `site/tests/quadro-pedido.test.mjs`

**Interfaces:**
- Consumes: `Catalogo`, `acharRevisao`, tipos.
- Produces:
  - `criarPedido(c: Catalogo, dados: { numero: string; cliente: string; obra: string; destino: string; variante: Variante }, existentes: Pedido[], agora?: () => string): Pedido` (fixa `revisao`; um `ItemPedido` por item do catálogo, `feito: false`)
  - `marcarItem(p: Pedido, itemId: string, feito: boolean, agora?: () => string): Pedido` (imutável)
  - `observar(p: Pedido, itemId: string | null, texto: string): Pedido` (`null` = observação geral)
  - `progresso(p: Pedido): { feitos: number; total: number }`
  - `pendencias(p: Pedido, c: Catalogo): string[]` (um texto por item com `codigoPeca === null`, no formato `SW: código de peça pendente`)

- [ ] **Step 1:** Testes: `criarPedido` rejeita número repetido (`/já existe um pedido/`), cliente vazio (`/informe o cliente/`) e variante 15 kW sem catálogo (mensagem da Task 2), e não altera `existentes`; fixa `revisao: 1`; `marcarItem` não muta o original; `progresso` conta; `pendencias` devolve exatamente 1 texto para a fixture.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): pedido e checklist`.

---

### Task 6: Armazenamento local

**Files:** Create `site/src/quadro/store.ts`, `site/tests/quadro-store.test.mjs`

**Interfaces:**
- Produces:
  - `interface QuadroStore { listar(): Pedido[]; salvar(p: Pedido): void; remover(id: string): void; observacoes(): Observacao[]; registrar(o: Observacao): void; reiniciar(): void }` (`Observacao` definido na Task 10 em `tipos.ts`; nesta task usar `{ id: string; pedidoId: string; itemId: string | null; texto: string; em: string }`)
  - `criarStore(armazem?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): QuadroStore` (chave `vp-quadro-v1`; sem `armazem` usa `localStorage`; se indisponível, reserva em memória)

- [ ] **Step 1:** Testes com `armazem` falso: salvar e listar; `reiniciar` apaga; `setItem` lançando `QuotaExceededError` faz `salvar` lançar `Error('O armazenamento está cheio. Exporte os pedidos ou apague os de teste.')` **sem perder** o que já estava; `getItem` lançando faz o store funcionar em memória.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): armazenamento local`.

---

### Task 7: Etiquetas: montar, selecionar, editar

**Files:** Create `site/src/quadro/etiquetas.ts`, `site/tests/quadro-etiquetas.test.mjs`

**Interfaces:**
- Produces:
  - `montarEtiquetas(p: Pedido, c: Catalogo): Etiqueta[]` (uma por item e por unidade de `quantidade` apenas para família `componente`; `fio` gera uma etiqueta por ponta; `pendente: true` quando `codigoPeca === null`; respeita `etiquetaEditada` e remove as `removida`)
  - `selecionar(todas: Etiqueta[], filtro: { blocos?: string[]; ids?: string[] }): Etiqueta[]` (sem filtro devolve tudo)
  - `blocosDe(todas: Etiqueta[]): { bloco: string; total: number }[]`
  - `editarEtiqueta(p: Pedido, itemId: string, linhas: string[]): Pedido` e `removerEtiqueta(p: Pedido, itemId: string): Pedido`

- [ ] **Step 1:** Testes com a fixture: `montarEtiquetas` devolve as etiquetas da fixture e a de código pendente vem com `pendente: true`; o fio `KY4:12` gera duas etiquetas, uma com `pontaA.borne === 'KY4:12'` e `pontaA.componente === 'KCB-B4A'` e outra com `CIS1:1`; `selecionar(todas, { blocos: ['botoeira-inspecao'] })` só devolve esse bloco; `selecionar(todas, { ids: [um] })` devolve 1; `editarEtiqueta` troca as linhas e marca `editada: true`; `removerEtiqueta` some da lista; quantidade 3 gera 3 etiquetas de componente.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): modelo de etiquetas e impressão seletiva`.
- [ ] **GATE (humano):** antes da Task 8, mostrar ao Gelson um mockup (aba do navegador, a mesma ferramenta de mockups usada na conversa) das três famílias de etiqueta em tamanho real: componente em duas linhas, bandeira `|----|` e quadro 150×150 e 100×100. A Task 8 só começa com o "ok" dele.

---

### Task 8: ZPL e plano B em HTML

**Files:** Create `site/src/quadro/zpl.ts`, `site/tests/quadro-zpl.test.mjs`

**Interfaces:**
- Consumes: `Etiqueta`.
- Produces:
  - `export const PONTOS_POR_MM = 12`
  - `etiquetaZpl(e: Etiqueta, x: number): { zpl: string; excede: boolean }` (conteúdo de uma etiqueta 300×180 deslocada `x` pontos; componente: texto na vertical em até 2 linhas, `^A0R`; fio: borne vertical nas duas extremidades e componente no miolo; reduz a fonte até o mínimo e devolve `excede: true` se ainda não couber)
  - `linhaZpl(quatro: (Etiqueta | null)[]): string` (começa em `^XA^MTT^CI28^PW1236^LL180^LH0,0`, termina em `^PQ1,0,1,Y^XZ`; `null` deixa o vão vazio)
  - `linhasZpl(todas: Etiqueta[]): string` (agrupa de 4 em 4)
  - `etiquetaQuadroZpl(d: { numero: string; destino: string; tensao: number; potenciaKw: number }, tam: { larguraMm: number; alturaMm: number }): string` (`^PW`/`^LL` calculados de `tam × 12`)
  - `paginasHtml(todas: Etiqueta[]): string` (plano B: HTML com `@page { size: 103mm 15mm }`, uma página por linha de 4 células de 25×15 mm)

- [ ] **Step 1:** Testes: `linhaZpl` com 4 etiquetas contém `^PW1236`, `^LL180` e quatro `^FO` com x = 0, 312, 624, 936 (300 + 12 por coluna); `etiquetaQuadroZpl(d, {larguraMm:100,alturaMm:100})` contém `^PW1200` e `^LL1200`, e com 150×150 contém `^PW1800`; tag `KY4:12` aparece nas duas extremidades de uma bandeira; etiqueta com texto de 60 caracteres devolve `excede: true` (Review Focus 1) e a etiqueta curta `false`; `paginasHtml` de 5 etiquetas gera 2 páginas.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Referência de estilo: `C:\dev\ZebraImpressora\etiquetas-quadro.zpl` (`^XA^MTT^CI28^PW…^LL…^LH0,0 … ^FO…^A0R,…^FB…^FD…^FS … ^XZ`).
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): geração de ZPL e plano B`.
- [ ] **GATE (humano, fora do código):** imprimir uma linha de teste na Zebra real e confirmar largura de 4 colunas, margem e intervalo. Ajustar as constantes de `zpl.ts` se necessário, em commit separado.

---

### Task 9: Envio para a impressora

**Files:** Create `site/src/quadro/impressao.ts`, `site/tests/quadro-impressao.test.mjs`

**Interfaces:**
- Produces:
  - `listarImpressoras(f?: typeof fetch): Promise<{ nome: string; uid: string }[]>` (tenta `https://localhost:9101` e depois `http://localhost:9100`, `GET /available`, campo `printer`)
  - `enviarZpl(zpl: string, impressora: { uid: string; nome: string }, f?: typeof fetch): Promise<void>` (`POST /write`, corpo `{ device, data }`, `text/plain`)
  - `imprimirPlanoB(html: string, janela?: Window): void` (abre o diálogo do sistema)
  - Erro padrão: `Error('O Zebra Browser Print não respondeu. Abra o programa no computador ou use o plano B (diálogo do navegador). Sua seleção foi mantida.')`

- [ ] **Step 1:** Testes com `fetch` falso: usa 9101 e, falhando, 9100; devolve a lista de impressoras; com ambas falhando `listarImpressoras` lança o erro padrão (Review Focus 4); `enviarZpl` envia `POST` com a ZPL e o `device`; `imprimirPlanoB` chama `document.write` e `print` da janela falsa.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Referência: `010_GestaoImportacao/src/etiquetas-impressoras.js` (`bpChamar`).
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): envio para Zebra e plano B`.

---

### Task 10: Aprendizado e novas revisões

**Files:** Create `site/src/quadro/aprendizado.ts`, `site/tests/quadro-aprendizado.test.mjs`; Modify `site/src/quadro/tipos.ts` (adicionar `Observacao`)

**Interfaces:**
- Produces:
  - `type Observacao = { id: string; pedidoId: string; itemId: string | null; texto: string; em: string }`
  - `avisos(obs: Observacao[], limite?: number): { itemId: string; total: number }[]` (padrão `limite = 3`, só `itemId` não nulo)
  - `type Mudanca = { itemId: string; campo: 'descricao' | 'codigoPeca' | 'quantidade' | 'tag'; valor: string | number } | { itemId: string; remover: true } | { adicionar: ItemCatalogo }`
  - `promoverRevisao(r: Revisao, mudancas: Mudanca[], agora?: () => string): Revisao` (devolve a revisão `r.revisao + 1`, sem mudar `r`)
  - `exportarRevisao(r: Revisao): string` (JSON formatado, pronto para ir ao repositório)

- [ ] **Step 1:** Testes: 3 observações no mesmo `itemId` geram 1 aviso; 2 não geram; `promoverRevisao` aumenta a revisão, aplica as mudanças e deixa a revisão original intacta; um pedido criado antes (`criarPedido` com a revisão 1) continua com `revisao: 1` e `acharRevisao(c, v, p.revisao)` ainda devolve a original quando as duas existem no catálogo (Review Focus 5); `exportarRevisao` produz JSON que passa em `validarCatalogo` dentro de `{ revisoes: [r] }`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): aprendizado e promoção de revisão`.

---

### Task 11: Calculadora de cabos

**Files:** Create `site/src/quadro/cabos.ts`, `site/tests/quadro-cabos.test.mjs`

**Interfaces:**
- Produces: `calcularCaboManobra(entrada: EntradaCabos): ResultadoCabos` com `EntradaCabos = { tipo: 'MR' | 'MRL'; paradas?: number | string; pisoAPiso?: number | string; profundidadePoco: number | string; overhead: number | string; margemMrl?: number | string; distanciaMr?: number | string; cursoM?: number | string }` e `ResultadoCabos = { ok: true; tipo; curso; seio; cabine; extra; extraRotulo; total; comprar } | { ok: false; erro: string }`; `PADRAO_CABOS = { tipo: 'MRL', paradas: 9, pisoAPiso: 3.0, profundidadePoco: 1.5, overhead: 4.5, margemMrl: 2.0, distanciaMr: 4.0 }`

Conta, **sem alterar** (decisão do Gelson de 06/11/2026): `curso = cursoM ?? (paradas−1)×pisoAPiso`; `alturaSeio = poço − 0,15`; `seio = 2×alturaSeio + π×alturaSeio/2`; `cabine = 1,50 + 3,00 + 2,00`; `extra = MRL ? margemMrl : distanciaMr`; `total = curso + overhead + seio + cabine + extra`; `comprar = ceil(total)`. Erros: `A quantidade de paradas deve ser no mínimo 2.` e `A profundidade do poço deve ser maior que a folga do chão (15 cm).`

- [ ] **Step 1:** Portar os testes do hub (`calculadora-cabo-manobra-calc.test.js`): padrão dá `curso 24`, `seio 4.82`, `cabine 6.5`, `total 41.82`, `comprar 42`; MR troca a margem pela distância (`total = 24+4.5+4.82+6.5+4`) e o rótulo casa `/furo/`; aceita texto; 1 parada ou vazio ou poço 0,15 devolvem `ok: false` (`/15 cm/`); `cursoM: 27` dá `total 44.82`, `comprar 45`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar a mesma conta em TypeScript.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(quadro): calculadora de cabos`.

---

### Task 12: Casca da interface e tema (direção B)

**Files:**
- Create: `site/src/quadro/app.tsx`, `site/src/quadro/tema.css`, `site/src/quadro/catalogo-embutido.ts`, `site/src/quadro/textos.ts`
- Modify: `site/src/main.tsx` (um botão e uma rota "Quadros" que renderiza `<QuadrosApp />`; nada mais)

**Interfaces:**
- Produces: `QuadrosApp(): JSX.Element` com lateral de etapas (Dados, Montagem, Fiação, Conferência, Folha final) e as abas Pedidos, Calculadora de cabos e Observações; contexto `useQuadro(): { catalogo: Catalogo; store: QuadroStore }`; `TEXTO_AUTOTUNING: string | null = null`.
- `catalogo-embutido.ts` carrega `site/catalogo/*.json` por `import.meta.glob(..., { eager: true })` e passa por `validarCatalogo`. Até o GATE da Task 4, aponta para a fixture de demonstração `site/catalogo/demo.json` (dados fictícios).

- [ ] **Step 1:** Criar `tema.css` com as variáveis da direção B (`--petroleo: #0b3a53`, `--petroleo-2: #16506f`, `--verde: #1f9d73`, `--ambar: #8a5a00`, fundo `#eef3f6`, cartões com raio 12 px) e **não** alterar `style.css`.
- [ ] **Step 2:** Implementar `QuadrosApp`, o contexto e a rota em `main.tsx`.
- [ ] **Step 3:** Rodar `npm run build`. Esperado: verde, sem erro de tipos.
- [ ] **Step 4:** Rodar `npm run dev` e abrir `http://localhost:5173/`: a Bancada continua igual e a aba "Quadros" abre a casca. Conferir com `npm test` que nenhum teste existente quebrou.
- [ ] **Step 5:** Commit `feat(quadro): casca da interface e tema`.

---

### Task 13: Entrevista do pedido e lista de pedidos

**Files:** Create `site/src/quadro/telas/Entrevista.tsx`, `site/src/quadro/telas/Pedidos.tsx`

**Interfaces:**
- Consumes: `criarPedido`, `variantesDisponiveis`, `store`.
- Produces: `Entrevista({ onCriado }: { onCriado: (p: Pedido) => void })` com campos número do pedido, cliente, obra, destino, casa de máquinas, tensão, potência (lista de potências + "Personalizada", que mostra o aviso de variante sem lista e **não** habilita o botão); `Pedidos({ onAbrir })` com cartões e anel de progresso.

- [ ] **Step 1:** Implementar as duas telas, mostrando o erro de `criarPedido` em texto, sem gravar.
- [ ] **Step 2:** Rodar `npm run build`. Esperado: verde.
- [ ] **Step 3:** Conferir no navegador (`npm run dev`): criar um pedido fictício `DEMO-Q-001`, ver o erro de número repetido, ver a potência personalizada bloqueada.
- [ ] **Step 4:** Commit `feat(quadro): entrevista do pedido`.

---

### Task 14: Checklist, observações e folha A4 final

**Files:** Create `site/src/quadro/telas/Checklist.tsx`, `site/src/quadro/telas/Folha.tsx`, `site/tests/quadro-folha.test.mjs`; Create `site/src/quadro/folha.ts` (função pura)

**Interfaces:**
- Produces:
  - `dadosFolha(p: Pedido, c: Catalogo): { bloqueada: boolean; motivos: string[]; linhas: { feito: boolean; tag: string; descricao: string; codigoPeca: string; observacao: string }[]; autotuning: string; procedimentos: string }` (`bloqueada` quando `pendencias(p, c).length > 0`; `codigoPeca` mostra `PENDENTE`; `autotuning` e `procedimentos` mostram `PENDENTE` enquanto `TEXTO_AUTOTUNING` for `null`)
  - `Checklist({ pedido }: { pedido: Pedido })` agrupado por bloco, flega por item, campo de observação por item e geral, painel "A bancada anotou" usando `avisos`, botão "Propor nova revisão" (usa `promoverRevisao` e `exportarRevisao`)
  - `Folha({ pedido }: { pedido: Pedido })` com folha em A4 (`@page { size: A4 }`), campos "Montado por", "Conferido por" e data, e botão Imprimir **desabilitado** quando `bloqueada`

- [ ] **Step 1:** Testes de `dadosFolha`: com a fixture `bloqueada === true` e `motivos` contém `SW: código de peça pendente` (Review Focus 3); depois de preencher o código no catálogo de teste, `bloqueada === false`; `autotuning === 'PENDENTE'`; a linha do item pendente mostra `codigoPeca === 'PENDENTE'`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar `folha.ts` e as duas telas.
- [ ] **Step 4:** Rodar testes e `npm run build`. Conferir no navegador a impressão em A4 (pré-visualização do sistema).
- [ ] **Step 5:** Commit `feat(quadro): checklist, observações e folha final`.

---

### Task 15: Tela de etiquetas

**Files:** Create `site/src/quadro/telas/Etiquetas.tsx`

**Interfaces:**
- Consumes: `montarEtiquetas`, `selecionar`, `blocosDe`, `editarEtiqueta`, `removerEtiqueta`, `linhasZpl`, `etiquetaQuadroZpl`, `paginasHtml`, `listarImpressoras`, `enviarZpl`, `imprimirPlanoB`.
- Produces: `Etiquetas({ pedido }: { pedido: Pedido })`: blocos com caixa de seleção ("Tudo" ou só um bloco), marcação de etiquetas individuais, edição e remoção com observação, escolha do tamanho da etiqueta do quadro (150×150, 100×100 ou personalizado), pré-visualização, escolha da impressora e botão **Imprimir na Zebra**; erro da Task 9 mostra a mensagem e oferece **Plano B**, preservando a seleção.

- [ ] **Step 1:** Implementar a tela, com a marca `PENDENTE` visível nas etiquetas pendentes e o aviso `excede` quando houver.
- [ ] **Step 2:** Rodar `npm run build`. Esperado: verde.
- [ ] **Step 3:** Conferir no navegador: selecionar só a botoeira de inspeção; marcar 2 etiquetas; fechar o Browser Print e ver o erro e o plano B; trocar para 100×100.
- [ ] **Step 4:** Commit `feat(quadro): tela de etiquetas`.

---

### Task 16: Tela da calculadora de cabos

**Files:** Create `site/src/quadro/telas/Calculadora.tsx`

**Interfaces:**
- Consumes: `calcularCaboManobra`, `PADRAO_CABOS`.
- Produces: `Calculadora()` com os campos de `EntradaCabos`, o resultado (curso, seio, cabine, extra, total, comprar) e o erro em texto. Entrada em branco mostra o aviso e nunca `NaN`.

- [ ] **Step 1:** Implementar a tela.
- [ ] **Step 2:** Rodar `npm run build`. Esperado: verde. Conferir no navegador que o padrão mostra `42` metros a comprar.
- [ ] **Step 3:** Commit `feat(quadro): tela da calculadora de cabos`.

---

### Task 17: Fechamento

**Files:** Modify `README.md` (seção "Quadros de comando"), `docs/superpowers/specs/…-design.md` (marcar o que foi entregue)

- [ ] **Step 1:** Documentar no README como rodar, o que é demonstração e o que depende do login e do GATE do catálogo.
- [ ] **Step 2:** Rodar `cd site && npm ci && npm test && npm run build`. Esperado: tudo verde.
- [ ] **Step 3:** Conferir manualmente o fluxo completo com dados fictícios: entrevista, checklist, etiquetas, folha final bloqueada e depois liberada.
- [ ] **Step 4:** Commit `docs(quadro): README e estado da entrega`. **Não** fazer push nem abrir PR sem pedido do Gelson.

---

## Fora deste plano (planos próprios depois)

- Login com SSO `vpsistema.com` e banco compartilhado (Supabase) para pedidos, observações e revisões.
- Catálogo das demais variantes (15 kW, 380 V, 440 V, 30 kW, com casa de máquinas).
- Fiação externa (poço, caixa de corrida, caixa de inspeção do poço).
- Texto aprovado de autotuning e procedimentos.

## Self-Review (feita)

- **Cobertura da spec:** 7.1 variantes (Tasks 2, 5, 13), 7.2 entrevista (13), 7.3 catálogo (2 a 4), 7.4 checklist e folha (5, 14), 7.5 etiquetas, blocos, edição e tamanhos (7, 8, 15), 7.6 visual (12), 7.7 aprendizado (10, 14), 7.9 calculadora (11, 16), 9 acesso (restrição global, Task 12 e 17), 10.1 decisões (Tasks 4, 5, 14).
- **Consistência de tipos:** `Pedido`, `Etiqueta`, `Revisao`, `Observacao` e as funções são usados com os mesmos nomes em todas as tasks.
- **Lacuna conhecida:** o catálogo real depende do GATE da Task 4 (conferência da Engenharia) e do teste na Zebra (Task 8).
