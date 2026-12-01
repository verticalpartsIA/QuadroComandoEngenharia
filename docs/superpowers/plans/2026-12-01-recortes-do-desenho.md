# Recortes do desenho Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma imagem recortada do desenho, com pontos clicáveis de vários componentes, publicada pelo administrador e retirável do ar a qualquer momento.

**Architecture:** Três tabelas novas (recorte, componentes do recorte, pontos), com RLS e gatilhos, usando o bucket privado `quadro-pecas` que já existe. A tela da foto de peça vira um componente de "imagem com pontos" usado pelos dois. A foto de peça mantém o comportamento atual.

**Tech Stack:** React 18, Vite 5, Tailwind 3, supabase-js, `node --test` (Node 24), PGlite.

**Spec:** `docs/superpowers/specs/2026-12-01-recortes-do-desenho-design.md` (aprovado em 2026-12-01).

## Global Constraints
- O repositório é público: nenhum recorte, sinal ou ligação real em código, teste, migração ou documento. Testes usam componentes inventados `AA`, `BB`.
- Imagem só em armazenamento privado. Nada em `site/public`. Sem dependência nova.
- Aviso fixo, texto exato, junto de todo recorte e para todos os perfis: `Desenho do fabricante. Para ligar, vale a resposta confirmada.`
- **Ordem de entrega: a migração vai ao banco real ANTES do merge.** `lerQuadro` falha se uma tabela não existe, e isso derruba todas as telas de produção. A migração só acrescenta; o site atual continua funcionando com ela. A prévia do PR usa o banco real e só funciona depois da migração.
- Migração no banco real exige `CONFIRMO` do Gelson na conversa; push, PR, merge e carga de dados, o pedido dele.
- Publicar o primeiro recorte para a equipe depende de o Gelson responder sobre a permissão de uso dos desenhos.
- Interface em português; uso no celular, sem rolagem lateral da página.
- Comandos rodam em `site/`. Suíte: `npm test`; build: `npm run build`.

## Review Focus
1. Borne novo cadastrado em componente de um recorte já publicado: o recorte sai do ar, porque passou a ter pino sem ponto (Tarefa 1).
2. Tabela nova ausente no banco: a leitura inteira falha com erro visível, sem mostrar quadro pela metade (Tarefa 2).
3. Muitos pinos próximos no celular: com "Ampliar" a 4×, cada ponto é tocável sem cobrir o vizinho (Tarefa 3, navegador).
4. Imagem que não abre num recorte já publicado ou em edição: nenhum ponto, nem toque, nem publicação (Tarefas 3 e 4).
5. Dois recortes com o mesmo borne: cada um mostra só os seus pontos (Tarefas 2 e 3).

---

### Task 1: Banco

**Files:**
- Create: `site/supabase/migrations/20261201000001_quadro_recortes.sql`
- Test: `site/tests/quadro.recortes.db.test.ts` (mesma montagem de `tests/quadro.pecas.db.test.ts`)

**Interfaces (Produces):**
- `quadro_recortes(id identity pk, nivel smallint 1..15, titulo text, folha text, arquivo text, largura int, altura int, publicado bool default false)`; textos sem vazio; `largura`, `altura` > 0.
- `quadro_recorte_componentes(id identity unique, recorte_id fk cascade, componente_id fk, pk(recorte_id, componente_id))`
- `quadro_recorte_pontos(id identity unique, recorte_id fk cascade, borne_id fk, x numeric 0..1, y numeric 0..1, pk(recorte_id, borne_id))`
- `authenticated`: select nas três; insert em `quadro_recortes(nivel, titulo, folha, arquivo, largura, altura)`; update em `quadro_recortes(titulo, folha, arquivo, largura, altura, publicado)`; insert e delete em `quadro_recorte_componentes`; insert e update em `quadro_recorte_pontos`. Escrita só `private.is_admin()`.
- Leitura: admin tudo; `private.pode_ver_quadro()` só publicado; componentes e pontos por `exists` no recorte visível.
- `storage.objects`: política de select **adicional** para `quadro-pecas` quando o nome é arquivo de recorte publicado. O envio pelo admin já é permitido.

- [ ] **Step 1: Escrever os testes** (um `it` por linha; asserções):
  - `não publicado: só o admin vê recorte, componentes, pontos e arquivo` → admin `[1,1,n,1]`, técnico `[0,0,0,0]`
  - `publicado: técnico vê; cliente não; visitante recusado` → `/permission denied/`
  - `técnico não cria, não altera, não apaga` → update/delete devolvem `[]`; insert `/row-level security/`
  - `publicar sem ponto em algum borne dos componentes é recusado pelo banco` → `/falta ponto/`, continua não publicado
  - `publicar sem componente, ou com componentes sem borne, é recusado` → `/falta ponto/`
  - `inserir já publicado grava como não publicado`
  - `ponto de borne fora dos componentes do recorte é recusado` → `/não é de um componente/`
  - `mover ponto tira do ar`; `incluir componente tira do ar`; `retirar componente tira do ar e apaga só os pontos dele`
  - `trocar a imagem apaga os pontos e despublica, mesmo pedindo publicado junto`
  - `borne novo num componente do recorte tira do ar`
  - `tirar do ar mantém os pontos`
  - `o mesmo borne pode ter ponto em dois recortes, um em cada` (segundo ponto no mesmo recorte: chave duplicada)
  - `arquivo de recorte não publicado não é lido pelo técnico, mesmo com foto de peça publicada no bucket`
- [ ] **Step 2: Rodar** `node --test tests/quadro.recortes.db.test.ts` → FAIL, relação `quadro_recortes` não existe.
- [ ] **Step 3: Escrever a migração.** Gatilhos `security definer set search_path = ''`, com `revoke all ... from public`, como em `20261130000003_quadro_pecas.sql`. A regra de publicação fica no gatilho `before update`, quando `new.publicado and not old.publicado`.
- [ ] **Step 4: Rodar** o teste novo e `npm test` → tudo PASS (inclui os testes atuais de foto de peça).
- [ ] **Step 5: Commit** `automacao.vpsistema.com: banco dos recortes do desenho`

### Task 2: Dados e regras

**Files:**
- Modify: `site/src/lib/quadro/dados.ts`, `site/src/lib/quadro/pontos.ts`, `site/src/pages/producao/Guarda.tsx` (`montarVisao`)
- Test: `site/tests/quadro.dados.test.ts` (acrescentar as três tabelas em `TABELAS`), `site/tests/quadro.resumo.test.ts`

**Interfaces (Produces):**
- `interface Recorte { id: number; nivel: number; titulo: string; folha: string; arquivo: string; largura: number; altura: number; publicado: boolean; componentes: number[] }`
- `interface PontoRecorte { id: number; recorte_id: number; borne_id: number; x: number; y: number }`
- `Quadro` ganha `recortes: Recorte[]` e `pontosRecorte: PontoRecorte[]`; `componentes` de cada recorte vem de `quadro_recorte_componentes`.
- `bornesSemPontoNoRecorte(bornes: Borne[], recorte: Recorte, pontos: PontoRecorte[]): Borne[]` (bornes dos componentes do recorte sem ponto nele)
- `criarRecorte(cliente, campos: { nivel: number; titulo: string; folha: string }, arquivo: Blob, tamanho: { largura: number; altura: number }): Promise<number | null>`
- `trocarImagemDoRecorte(cliente, id: number, arquivo: Blob, tamanho): Promise<boolean>`
- `mudarComponenteDoRecorte(cliente, recorteId: number, componenteId: number, incluir: boolean): Promise<boolean>`
- `salvarPontoRecorte(cliente, ponto: { recorte_id: number; borne_id: number; x: number; y: number }): Promise<boolean>`
- `publicarRecorte(cliente, id: number, arquivo: string): Promise<boolean>` (condicionado ao `arquivo` visto)
- `tirarDoAr(cliente, tabela: 'quadro_pecas' | 'quadro_recortes', id: number): Promise<boolean>`
- Imagens em `recortes/<uuid>.<ext>` no `PECAS_BUCKET`; mesmos limites de `fotoDePecaAceita`; endereço por `urlDaPeca`.
- Toda função de escrita devolve `true`/id só se a linha voltou.

- [ ] **Step 1: Testes.** `lerQuadro` entrega `recortes` com `componentes` agrupados e `pontosRecorte`; recorte sem componente vem com `[]`; erro em qualquer tabela nova rejeita a leitura inteira; `montarVisao` para não administrador remove recorte não publicado; `bornesSemPontoNoRecorte` ignora ponto de outro recorte e borne de componente fora da lista; cada função de escrita devolve falso quando nenhuma linha volta; `criarRecorte` recusa tipo não aceito sem enviar nada.
- [ ] **Step 2: Rodar** os dois arquivos → FAIL por export ou campo ausente.
- [ ] **Step 3: Implementar.** Publicação usa `podePublicarFoto` com `peca: { arquivo, publicada: recorte.publicado }`.
- [ ] **Step 4: Rodar** `npm test` e `npm run build` → PASS.
- [ ] **Step 5: Commit** `automacao.vpsistema.com: leitura e gravação dos recortes`

### Task 3: Ver o recorte

**Files:**
- Create: `site/src/pages/producao/ImagemComPontos.tsx` (o miolo de `FotoPeca.tsx`), `site/src/pages/producao/RecorteDesenho.tsx`
- Modify: `FotoPeca.tsx` (passa a usar o miolo; mesmas props), `Nivel.tsx`, `TelaBorne.tsx`
- Test: `site/tests/quadro.resumo.test.ts`

**Interfaces:**
- `ImagemComPontos`: recebe `arquivo`, `largura`, `altura`, `alt`, `cabecalho: ReactNode`, `pontos: { id: number; borne_id: number; x: number; y: number }[]`, `bornes`, `nomeDoPonto(b: Borne): string`, `marcados`, `ocultos?`, `aoEscolher?`, `aoTocarImagem?`, `aoAbrir?`, `zooms: number[]`, `compacto?: boolean`. Mantém: ponto e toque só com a imagem desenhada; aviso de falha.
- `RecorteDesenho`: mesmas props de interação, mais `recorte: Recorte`; mostra título, `Folha <folha>` e o aviso fixo (`AVISO_RECORTE`, exportado de `pontos.ts`). `zooms = [100, 220, 400]`, `compacto` (ponto de 20 px, fundo translúcido). `aria-label` do ponto: `<código> <marcação> <rótulo>`.
- Foto de peça: `zooms = [100, 220]`, sem `compacto`.
- `Nivel`: recortes do nível acima dos componentes; tocar num ponto vai a `/producao/borne/:id`.
- `TelaBorne`: recortes que têm ponto do borne aparecem na aba **Desenho do fabricante**, acima das referências, com o borne marcado e os destinos diretos marcados (só os que a resposta já mostra). Com `resposta.semLiberacao`, não aparecem. *(Aba e ocultação: decisão deste plano, seguindo a regra atual "sem liberação, nada além do aviso".)*

- [ ] **Step 1: Teste** `AVISO_RECORTE` é exatamente `Desenho do fabricante. Para ligar, vale a resposta confirmada.` → FAIL.
- [ ] **Step 2: Implementar.**
- [ ] **Step 3:** `npm test` e `npm run build` → PASS.
- [ ] **Step 4: Navegador**, com página temporária de dados inventados servida com a política lida de `public/.htaccess` (um segundo endereço local no lugar do Supabase; página e servidor não vão para o repositório): aviso presente; tocar num ponto abre o borne certo; imagem quebrada → zero pontos e alerta; borne com dois recortes mostra cada um com os seus pontos; largura 375 px sem rolagem lateral da página; a 400%, com pontos a 8% um do outro numa imagem de 1000 px, um não cobre o outro; foto de peça continua igual.
- [ ] **Step 5: Commit** `automacao.vpsistema.com: recorte do desenho nas telas de nível e de borne`

### Task 4: Editor do administrador e "Tirar do ar"

**Files:**
- Create: `site/src/pages/producao/RecorteEditor.tsx`
- Modify: `site/src/App.tsx` (rotas `/producao/recorte/novo/:nivel` e `/producao/recorte/:id`, fora da `Guarda`, como a de foto), `Nivel.tsx` (links do admin: `Novo recorte neste nível`, `Editar recorte`), `FotoEditor.tsx` (botão `Tirar do ar`)

**Behavior:** não admin → `/producao`. Criar: título, folha e imagem, todos obrigatórios. Depois: caixas de componentes (os do nível primeiro); lista de bornes agrupada por componente, com ✓; escolher borne e tocar; avança ao próximo sem ponto; "Para publicar, falta marcar: …"; `Publicar recorte` com confirmação de que os pontos foram conferidos e de que as linhas do desenho ficarão visíveis à equipe; `Tirar do ar` (sem confirmação, só quando publicado); trocar imagem ou retirar componente com pontos pede confirmação, dizendo o que será apagado. Releitura pausada e botões travados durante gravação, como em `FotoEditor`.

- [ ] **Step 1: Implementar** reutilizando `ImagemComPontos` (via `RecorteDesenho`), `podePublicarFoto` e `bornesSemPontoNoRecorte`.
- [ ] **Step 2:** `npm test` e `npm run build` → PASS.
- [ ] **Step 3: Navegador** (mesma montagem da Tarefa 3): publicar desabilitado com borne faltando e com imagem quebrada; habilitado com tudo marcado e imagem visível; `Tirar do ar` aparece só no publicado, nas duas telas de edição.
- [ ] **Step 4: Commit** `automacao.vpsistema.com: edição e retirada do ar dos recortes`

### Task 5: Primeiro recorte e carga (fora do repositório)

**Files** (em `C:\dev\SitesProjetos\OpenECraft\conteudo\`, nunca no repositório):
- Create: `recortes\folha48-caixa-inspecao.png`, `quadro-nivel-13-poco.json`, `quadro-nivel-13-poco.sql`, `quadro-nivel-13-poco-relacao.md`

- [ ] **Step 1: Gerar a imagem** da caixa de inspeção do poço direto do PDF oficial (página PDF 50), cerca de 3000 px de largura, até 10 MB, sem a caixa de chaves do poço. Conferir na imagem que os nomes e números se leem.
- [ ] **Step 2: Montar o JSON.** Um componente por plugue, com **todos** os pinos (vazios inclusive), sinal como `rotulo`, nível 13, códigos com prefixo que identifique a caixa. **Toda ponta de linha traçada dentro da caixa também entra** (pinos da placa de extensão, terminais do interfone, tomadas e lâmpada), para nenhum ramo sumir. Ligações: só as traçadas, `tipo: "fio"`, `a_conferir`, sem cor, seção ou comprimento, fonte `Diagrama 19061867-ZL, folha /48 (desenho do fabricante)`.
- [ ] **Step 3: Conferir** cada pino e cada linha contra a folha ampliada; registrar na relação em `.md`, marcando o que não der para ler com certeza (esses não entram).
- [ ] **Step 4:** `node tools/carga-quadro.ts <json> <sql>` e executar o SQL num banco PGlite com as migrações e a carga atual; conferir as contagens contra a relação.
- [ ] **Step 5:** Entregar ao Gelson a imagem, a relação e o SQL.

## Entrega (cada passo só com o pedido do Gelson)
1. Aplicar a migração `20261201000001` no `vpquadrocomando` (`CONFIRMO`) e conferir tabelas, políticas e avisos do Supabase.
2. Push e PR; conferir a prévia; merge; conferir no site publicado.
3. Carga do nível 13.
4. O Gelson cria o recorte, envia a imagem, marca os pontos, confere e publica (depois da resposta sobre a permissão).
