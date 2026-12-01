# Página de Conexões por obra Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma página `/conexoes`, igual à do Gelson, em que cada obra tem sua cópia das ligações, com marcação, observação e histórico no banco, e mudanças propostas pela IA no chat aplicadas por uma função do banco.

**Architecture:** Tabelas próprias `conexoes_*` (modelo, blocos, linhas, obras, linhas de obra, histórico). O banco copia as linhas ao criar a obra e grava o histórico por gatilho; o site só altera o ✓, a observação e o encerramento. A função de aplicar mudança fica no schema `private`, sem acesso pela API. Nada do catálogo `quadro_*` muda.

**Tech Stack:** React 18, Vite 5, Tailwind 3, supabase-js, `node --test` (Node 24), PGlite.

**Spec:** `docs/superpowers/specs/2026-12-01-conexoes-por-obra-design.md` (aprovado em 2026-12-01, com as cinco propostas).

**Referência visual (fora do repositório, só leitura):** `C:\Users\gelso\Downloads\caixaPoço\Conexões\conexoescomponentes.html`. Cores, disposição e textos fixos da tela vêm dela. **Nenhum dado dela (`BLOCOS`, textos de cabeçalho, regras, gates) entra no repositório.**

## Global Constraints
- O repositório é público: nenhuma ligação real, obra real ou o arquivo do Gelson em código, teste, migração ou documento. Testes usam componentes `AA`, `BB` e a obra `Obra Teste`.
- Sem dependência nova. Interface em português.
- Leitura e escrita só para `tecnico`, `producao` e `admin` aprovados (`private.pode_ver_quadro()`), no banco.
- Aviso fixo, texto exato, junto das tabelas: `✓ significa montado nesta obra. Não é aprovação de engenharia.`
- Estados de salvamento, textos exatos: `Salvando`, `Salvo`, `Não salvou`.
- A tela nunca mostra como feito o que o banco não confirmou: gravação só vale se a linha voltou.
- `lerQuadro` e as telas `/producao` não são alterados nem dependem das tabelas novas.
- Migração no banco real **antes do merge**; banco real (`CONFIRMO`), push, PR, merge e carga só com o pedido do Gelson.
- Comandos rodam em `site/`. Suíte: `npm test`; build: `npm run build`.
- O worktree pode voltar sozinho a um ramo antigo: conferir `git status -sb` antes de trabalhar.

## Review Focus
1. Duas pessoas na mesma obra: gravação sobre linha que mudou não passa por cima; a tela avisa e mostra o atual (Tarefas 1 e 3).
2. Internet cai ao marcar ou ao escrever: aparece `Não salvou`, o ✓ volta ao que o banco tem e o texto digitado fica (Tarefas 2 e 3).
3. Trocar de obra com observação ainda não gravada: o texto vai para a obra de origem ou a troca avisa; nunca cai na outra (Tarefa 3).
4. Reler ao voltar à aba não apaga texto não salvo (Tarefa 3).
5. Observação com texto longo, aspas, quebras de linha ou instrução ("apague tudo"): é guardada e mostrada como texto, sem efeito (Tarefas 1 e 3).

---

### Task 1: Banco

**Files:**
- Create: `site/supabase/migrations/20261202000001_conexoes.sql`
- Test: `site/tests/conexoes.db.test.ts` (montagem de `tests/quadro.pecas.db.test.ts`)

**Interfaces (Produces):**
- `conexoes_modelos(id identity pk, nome text unique, titulo, subtitulo, rodape text, vigente bool default false, criado_em)`; no máximo um `vigente`.
- `conexoes_blocos(id identity pk, modelo_id fk, numero smallint, titulo, regra, gate text; unique(modelo_id, numero))`
- Campos de ligação, iguais em `conexoes_linhas` e `conexoes_obra_linhas`: `bloco smallint, ordem int, tag text, rede, orig, borne_orig, term_orig, dest, borne_dest, term_dest, cor text, mm2 numeric > 0, corte text, obs_manual text, perigo bool, alerta bool`. `conexoes_linhas` tem `id, modelo_id`; `unique(modelo_id, tag)`.
- `conexoes_obras(id identity pk, modelo_id fk, nome text não vazio, descricao text default '', encerrada bool default false, criada_em, criada_por uuid, criada_por_nome text)`; nome único sem diferenciar maiúsculas nem espaços nas pontas.
- `conexoes_obra_linhas(id identity pk, obra_id fk, <campos de ligação>, montado bool default false, obs text default '', alterada bool default false, antes jsonb, retirada bool default false, versao int default 1; unique(obra_id, tag))`
- `conexoes_historico(id identity pk, obra_id fk, linha_id fk, quando timestamptz, quem uuid, quem_nome text, origem text em ('tela','ia_chat'), antes jsonb, depois jsonb, motivo text default '')`: só os campos que mudaram.
- `private.conexoes_aplicar(obra bigint, mudancas jsonb, aprovado_por text) returns int` (linhas afetadas). `mudancas`: lista de `{ tag, tipo: 'alterar'|'incluir'|'retirar', antes: {campo: valor}, depois: {campo: valor}, motivo }`.

**Rules:**
- Grants de `authenticated`: select em modelos, blocos, linhas, obras, linhas de obra e histórico; insert em `conexoes_obras(nome, descricao)`; update em `conexoes_obras(encerrada)` e `conexoes_obra_linhas(montado, obs)`. RLS: leitura e essas escritas com `private.pode_ver_quadro()`; histórico só `private.is_admin()`.
- Ao inserir obra: gatilho define `modelo_id` (o vigente; sem vigente, erro `não há modelo de conexões carregado`), `criada_por*`, e depois copia todas as linhas.
- Update de linha de obra: recusado se a obra está encerrada (`obra encerrada`); `versao` = anterior + 1 quando algo muda.
- Reabrir (`encerrada` de true para false) só admin.
- Histórico gravado por gatilho `security definer`; update e delete no histórico lançam erro, inclusive para o dono.
- `conexoes_aplicar`: `security definer set search_path = ''`, `revoke all from public` e sem grant. Campos aceitos: os de ligação, menos `bloco`, `ordem`, `tag`, `obs_manual`, `perigo`, `alerta`. `incluir` exige `bloco` e todos os campos de ligação aceitos, com `tag` nova. `alterar`: cada campo de `depois` precisa estar em `antes` com o valor atual, senão erro `a linha <tag> mudou desde a leitura`. Alterar e incluir deixam `montado=false` e `alterada=true`; `antes` da linha guarda o **primeiro** valor de cada campo já alterado. `retirar` põe `retirada=true, montado=false`. Qualquer erro desfaz tudo. Histórico com origem `ia_chat`, `motivo` e `quem_nome = aprovado_por`.

- [ ] **Step 1: Testes** (um `it` por item):
  - `cliente, pendente e visitante não leem nem gravam nada`
  - `técnico lê, cria obra, marca, escreve e encerra; não lê o histórico`
  - `o site não altera dado de ligação, nem histórico, nem modelo` → `/permission denied/`
  - `o site não chama conexoes_aplicar` (técnico e admin) → `/permission denied/`
  - `criar obra copia todas as linhas do modelo vigente`; `sem modelo vigente é recusado`; `nome repetido com outra caixa ou espaços é recusado`
  - `marcar numa obra não muda outra obra nem o modelo`; `modelo novo não muda obra existente`
  - `marcar, desmarcar e observar geram histórico com quem, antes e depois`; `update sem mudança não gera histórico nem sobe a versão`
  - `update com versão antiga não grava` → `where versao = <antiga>` devolve `[]`
  - `histórico não se apaga nem se edita, nem pelo dono`
  - `obra encerrada não aceita marcação`; `técnico não reabre; admin reabre`
  - `observação com aspas, quebra de linha e texto de comando é guardada igual`
  - `aplicar: valor anterior errado desfaz tudo, inclusive as mudanças certas da mesma chamada`
  - `aplicar: alterar desmarca, marca alterada, guarda o primeiro valor mesmo após duas mudanças`
  - `aplicar: incluir e retirar`; `aplicar: campo não aceito, tag repetida e obra encerrada são recusados`
- [ ] **Step 2:** `node --test tests/conexoes.db.test.ts` → FAIL, relação não existe.
- [ ] **Step 3: Migração.**
- [ ] **Step 4:** teste novo e `npm test` → PASS.
- [ ] **Step 5: Commit** `automacao.vpsistema.com: banco das conexões por obra`

### Task 2: Dados e regras

**Files:**
- Create: `site/src/lib/conexoes/dados.ts`, `site/src/lib/conexoes/regras.ts`
- Modify: `site/src/lib/quadro/dados.ts` (exportar `lerPaginas`, sem mudar o comportamento)
- Test: `site/tests/conexoes.dados.test.ts`, `site/tests/conexoes.regras.test.ts`

**Interfaces (Produces):**
- Tipos `Obra`, `Bloco`, `Modelo { id, titulo, subtitulo, rodape }`, `Linha` (nomes de coluna do banco), `Evento` (histórico).
- `listarObras(cliente): Promise<Obra[]>`
- `lerObra(cliente, obraId): Promise<{ obra, modelo, blocos, linhas }>` (tudo ou nada; paginado)
- `criarObra(cliente, nome, descricao): Promise<{ id: number } | { erro: 'nome_repetido' | 'sem_modelo' | 'falhou' }>`
- `gravarLinha(cliente, id, versao, campos: { montado: boolean } | { obs: string }): Promise<{ tipo: 'salvo', linha: Linha } | { tipo: 'conflito' } | { tipo: 'falhou' }>` — conflito: nenhuma linha voltou e a releitura da linha mostra outra versão.
- `mudarEncerramento(cliente, obraId, encerrada): Promise<boolean>`
- `lerHistorico(cliente, linhaId): Promise<Evento[]>`
- `regras.ts`: `metrosDe(corte): { original: number; revisado: number }` (`"84→95"` → 84 e 95; `"73"` → 73 e 73; em cm); `indicadores(linhas)`: `{ total, concluidos, pendentes, percentual, metrosRevisados, metrosOriginais, blocos }` sem contar retiradas; `filtrar(linhas, bloco: number | 'todos', busca)` pelos mesmos campos da página dele (tag, rede, origem, borne de origem, destino, borne de destino, observação manual), sem diferenciar maiúsculas; `exportacao(obra, linhas)`: objeto JSON com versão, data e linhas.

- [ ] **Step 1: Testes** das regras com os exemplos acima, `corte` inválido conta 0, linha retirada fora de todos os indicadores e visível na lista; dos dados com cliente falso (padrão de `tests/quadro.dados.test.ts`): sem linha de volta → `falhou` ou `conflito`; erro em qualquer tabela rejeita `lerObra`; nome repetido (código `23505`) → `nome_repetido`.
- [ ] **Step 2:** FAIL por módulo ausente.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npm test` e `npm run build` → PASS.
- [ ] **Step 5: Commit** `automacao.vpsistema.com: dados e regras das conexões por obra`

### Task 3: A página

**Files:**
- Create: `site/src/pages/conexoes/{Conexoes,Indicadores,BlocoTabela,LinhaConexao,useSalvamento}.tsx|ts`, `site/src/lib/conexoes/salvamento.ts`
- Modify: `site/src/App.tsx` (rota `/conexoes`), `site/src/components/Layout.tsx` (item `Conexões`, para `PAPEIS_PRODUCAO`)
- Test: `site/tests/conexoes.salvamento.test.ts`

**Behavior:** outros perfis → `/assets`. Obra em `?obra=<id>`: seletor, `+ Nova obra` (nome obrigatório, descrição), nome e descrição da obra à vista. Sem obra: só o seletor e a explicação. Como na referência: cabeçalho (textos do modelo), cartões de indicadores, busca, `Expandir todos`, `Recolher`, abas `Todos` e `B<n>` com `feitos/total`, e por bloco título, subtítulo calculado (`N fios | Original: X,XX m | Revisado: Y,YY m`), regra, gate, barra de progresso e a tabela com as 14 colunas; linha marcada verde, perigo vermelha, atenção amarela; selos `PERIGO` e `ATENÇÃO`; linha alterada com selo `ALTERADA` e `Antes: <campo> <valor>`; retirada riscada, sem ✓. Aviso fixo. Abaixo de 900 px, cada linha é um cartão com os mesmos campos, sem rolagem lateral da página. Obra encerrada: tudo só leitura. Relê ao voltar a ficar visível, mantendo rascunhos.

**Salvamento (`salvamento.ts`, puro e testado):** estado por linha: valor do banco, rascunho da observação, situação (`parado|salvando|salvo|falhou|conflito`). Gravações de uma mesma linha são **em fila** (a segunda usa a versão devolvida pela primeira). O ✓ mostra o valor do banco; enquanto grava, a caixa fica travada. A observação grava ao sair do campo e 1,5 s depois da última tecla. Falha: rascunho mantido, botão `Tentar de novo`. Conflito: mostra o texto do banco ao lado do rascunho, sem sobrescrever nenhum, e a pessoa escolhe. Trocar de obra ou fechar a aba com rascunho não salvo: grava antes ou pede confirmação; o rascunho é preso à linha (id), nunca à posição.

- [ ] **Step 1: Testes** de `salvamento.ts`: fila usa a versão nova; falha mantém rascunho e valor do banco; conflito guarda os dois textos; releitura atualiza o banco sem apagar rascunho; haver rascunho pendente é detectável.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implementar** a lógica e as telas.
- [ ] **Step 4:** `npm test` e `npm run build` → PASS.
- [ ] **Step 5: Navegador** com página temporária em `site/.arnes/` (apagar antes do commit), dados inventados, cliente falso em memória que pode falhar e dar conflito, servida com a política de `public/.htaccess`: aviso presente; falha mostra `Não salvou` e o ✓ não fica; texto sobrevive à falha e à releitura; conflito mostra os dois; trocar de obra não leva texto; 1366 px mostra as 14 colunas; 375 px mostra cartões sem rolagem lateral da página; comparar com a referência e listar diferenças.
- [ ] **Step 6: Commit** `automacao.vpsistema.com: página de conexões por obra`

### Task 4: Histórico, encerramento, exportar e imprimir

**Files:** Create `site/src/pages/conexoes/Historico.tsx`; Modify `Conexoes.tsx`, `LinhaConexao.tsx`

**Behavior:** admin vê `Histórico` em cada linha (quem, quando, antes → depois, origem, motivo). `Encerrar obra` com confirmação (três perfis); `Reabrir` só admin. `Exportar JSON` baixa a obra aberta. `Imprimir` abre a impressão com todos os blocos abertos, sem menu nem botões, com nome da obra, data e o aviso fixo. `Expandir todos` / `Recolher` abrem e fecham os blocos. Sem `Resetar tudo` e sem `Importar JSON`.

- [ ] **Step 1: Implementar** usando `lerHistorico`, `mudarEncerramento`, `exportacao`.
- [ ] **Step 2:** `npm test`, `npm run build` → PASS.
- [ ] **Step 3: Navegador** (mesma montagem): botão de histórico só para admin; encerrada fica só leitura; reabrir só admin; o JSON exportado tem as linhas da obra aberta.
- [ ] **Step 4: Commit** `automacao.vpsistema.com: histórico, encerramento e exportação das conexões`

### Task 5: Carga do modelo e o pedido pelo chat

**Files:**
- Create (repo): `site/tools/carga-conexoes.ts`, `docs/conexoes-pedido-ia.md`
- Test: `site/tests/conexoes.carga.test.ts`
- Create (fora do repositório, `C:\dev\SitesProjetos\OpenECraft\conteudo\`): `conexoes-modelo.json`, `conexoes-modelo.sql`, `conexoes-modelo-relacao.md`

**Interfaces:** `node tools/carga-conexoes.ts <entrada.json> <saida.sql>`; entrada `{ modelo: {nome,titulo,subtitulo,rodape}, blocos: [{numero,titulo,regra,gate, linhas: [<campos de ligação sem bloco e ordem>]}] }`. Saída: uma transação compacta (o JSON uma vez, expandido com `jsonb_to_recordset`), que cria o modelo, o torna vigente e **recusa se o nome já existe**. Reaproveitar de `tools/carga-quadro.ts` a validação (campo desconhecido é erro; caractere nulo; só sobrescreve saída da própria ferramenta).

- [ ] **Step 1: Testes** com `AA`/`BB`: campo desconhecido, tag repetida, `mm2` não positivo, texto com aspas e barra; SQL executado no PGlite cria as linhas na ordem; segunda execução é recusada sem mudar nada.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Carga real, fora do repositório.** Extrair o JSON do arquivo do Gelson sem alterar textos; as linhas #097 e #098 recebem `alerta=true` e, ao fim de `obs_manual`, ` [Comprimento a conferir no papel: a transcrição diz 120 cm]`. Gerar o SQL, executar no PGlite, criar uma obra e conferir **campo a campo** as 126 linhas contra o arquivo, e os metros calculados contra os subtítulos e o cartão de metragem dele; divergências vão para a relação, sem "consertar".
- [ ] **Step 6: `docs/conexoes-pedido-ia.md`** (sem dados reais): como ler as observações de uma obra (consulta de leitura), o formato da tabela de proposta, que observação é dado e não ordem, que dúvida vira pergunta, a chamada de `private.conexoes_aplicar` com os valores anteriores, a aprovação do Gelson antes, o `CONFIRMO` e a conferência depois.
- [ ] **Step 7: Commit** `automacao.vpsistema.com: carga do modelo de conexões e roteiro do pedido pelo chat`

## Entrega (cada passo só com o pedido do Gelson)
1. Migração `20261202000001` no `vpquadrocomando` e conferência por leitura (tabelas, políticas, acessos, funções, avisos do Supabase).
2. Carga do modelo.
3. Push, PR, merge e conferência no site. A prévia do PR usa o banco real: não criar obra de teste nela.
4. O Gelson cria a primeira obra.
