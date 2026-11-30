# Telas de Produção, primeira entrega (força, níveis 1 a 3): plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O técnico escolhe um borne da força (RST → inversor → UVW) e vê destino, desenhos, todos os caminhos e o que faz, só com o que o administrador confirmou.

**Architecture:** Um cadastro de ligações no Supabase, com RLS que entrega ao técnico só o confirmado. Funções puras em TypeScript montam caminhos e respostas a partir das linhas recebidas; as telas React só desenham o resultado. Os dados reais entram por um arquivo de carga guardado fora do repositório.

**Tech Stack:** React 18, Vite 5, Tailwind 3, Supabase (supabase-js 2.119.2), `node --test` (Node 24), PGlite. Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-11-30-telas-producao-quadro-design.md`

## Global Constraints

- Trabalhar em `site/`. Antes da primeira tarefa: `npm ci`; `npm test` e `npm run build` devem passar.
- **O repositório é público** (`verticalpartsIA/QuadroComandoEngenharia`). Ligações reais, fotos e documentos não entram em código, teste, migração nem neste plano. Testes usam dados inventados (componentes `AA`, `BB`).
- Situações: `a_conferir`, `confirmada`, `em_conflito`, `arquivada`. `arquivada` é decisão deste plano: não há exclusão; ligação errada é arquivada.
- Estados do quadro: `viagem`, `parado`, `resgate`, com os rótulos "Em viagem", "Parado", "Resgate".
- Tipos de ligação: `fio`, `jumper`, `trilha`, `contato`.
- Papéis que veem as telas: `tecnico`, `producao`, `admin` aprovados. Cliente e não aprovado: nada.
- Só `admin` cria, altera e confirma.
- Texto exato no trecho oculto: `Daqui em diante não está liberado. Chame o responsável.`
- Título exato do aviso de ramo oculto: `Caminho incompleto`
- Aviso fixo, texto exato: `Antes de tocar: desligue todas as alimentações e a bateria da ERB, espere no mínimo 10 minutos e confirme a ausência de tensão. O QFB3 continua energizado com o QF desligado. Não toque nos bornes do motor de ímã permanente: ele gera tensão se girar.`
- Interface em português; funciona em 375 px de largura.
- Push na `main` publica o site sozinho. **Não fazer push, PR, merge nem aplicar nada no Supabase real sem o Gelson pedir.** Commits são locais.

## Review Focus

1. Borne com um ramo confirmado e outro oculto: o técnico vê o confirmado **e** `Caminho incompleto` (Tarefa 2).
2. Falha ao buscar a lista de bornes com ramos ocultos: a tela mostra erro, nunca uma resposta sem o aviso (Tarefa 3).
3. Mais de 1000 linhas (limite padrão da API): nenhum ramo some em silêncio (Tarefa 3).
4. Busca "AA 2" não pode trazer "AA 12"; "−" (menos tipográfico) equivale a "-"; marcação repetida em vários componentes lista todos (Tarefa 2).
5. Contato cadastrado sem nenhum estado, ou fio com estados: o banco recusa (Tarefa 1).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `site/supabase/migrations/20261130000001_quadro.sql` | tabelas, gatilhos, RLS, função de ramos ocultos |
| `site/supabase/migrations/20261130000002_quadro_fotos.sql` | armazenamento privado das fotos de conferência |
| `site/src/lib/quadro/tipos.ts` | tipos compartilhados e lista dos 15 níveis (só títulos) |
| `site/src/lib/quadro/caminhos.ts` | busca de caminhos e montagem da resposta (puro) |
| `site/src/lib/quadro/busca.ts` | busca de borne por texto (puro) |
| `site/src/lib/quadro/dados.ts` | leitura e escrita no Supabase |
| `site/src/pages/producao/` | `Niveis.tsx`, `Nivel.tsx`, `TelaBorne.tsx`, `DesenhoComponente.tsx`, `Caminhos.tsx`, `Conferencia.tsx`, `Guarda.tsx` |
| `site/tools/carga-quadro.ts` | valida o arquivo de carga e gera o SQL |
| `site/tests/quadro.*.test.ts` | testes |
| `site/src/App.tsx`, `site/src/components/Layout.tsx`, `site/tests/db.ts` | rotas, menu, base de teste |

---

### Task 1: Banco

**Files:**
- Create: `site/supabase/migrations/20261130000001_quadro.sql`
- Test: `site/tests/quadro.db.test.ts`

**Interfaces:**
- Consumes: `private.is_admin()`, `public.profiles`, `criarBanco()` de `tests/db.ts`.
- Produces (tabelas em `public`, chaves `bigint identity`):
  - `quadro_componentes(id, codigo text unique, nome text, tipo_desenho text in ('contatos','conector','equipamento','carga'), niveis smallint[] not null, apelidos text[] default '{}')`
  - `quadro_bornes(id, componente_id fk, marcacao text, par smallint not null, lado smallint in (0,1), unique(componente_id, marcacao), unique(componente_id, par, lado))`
  - `quadro_ligacoes(id, borne_a fk, borne_b fk, tipo, fechado_em text[] default '{}', cor text, secao_mm2 numeric, comprimento_cm int, numero_lista int, situacao default 'a_conferir', observacao_confirmacao text default '', foto_path text, confirmada_por uuid, confirmada_por_nome text, confirmada_em timestamptz, versao int default 0)`; checks: `borne_a <> borne_b`; `(tipo = 'contato') = (cardinality(fechado_em) > 0)`; `fechado_em <@ array['viagem','parado','resgate']`
  - `quadro_ligacao_notas(ligacao_id pk fk, fonte text not null, nota text default '')`: só admin lê e escreve
  - `quadro_ligacao_versoes(ligacao_id, versao, dados jsonb, pk(ligacao_id, versao))`: só admin lê; só gatilho escreve
  - `quadro_textos(id, componente_id fk null, borne_id fk null, texto text, situacao, confirmada_por, confirmada_por_nome, confirmada_em)`; exatamente um dos dois alvos; um texto por alvo
  - `quadro_referencias(id, nivel smallint, tipo text in ('desenho','manual'), documento text, pagina text, descricao text default '')`
  - `private.pode_ver_quadro() returns boolean`
  - `public.quadro_bornes_incompletos() returns setof bigint`: bornes com ao menos uma ligação em `a_conferir` ou `em_conflito`; vazio para quem não pode ver; `security definer`, `search_path = ''`; execute só para `authenticated`

Regras de gatilho (seguir `20261129000003_fichas.sql`):
- Inserção: nunca nasce `confirmada` (vira `a_conferir`; `em_conflito` é aceito); campos de confirmação nulos.
- Linha `confirmada` que muda `borne_a`, `borne_b`, `tipo`, `fechado_em`, `cor`, `secao_mm2`, `comprimento_cm` ou `numero_lista` volta a `a_conferir`.
- Ao passar para `confirmada`: preencher `confirmada_por = auth.uid()`, o nome vindo de `profiles.full_name`, a data, `versao + 1`, e gravar a versão. Os campos `confirmada_*` e `versao` não têm grant de escrita.
- Fora de `confirmada`: campos de confirmação nulos.
- `quadro_textos`: mesma regra, com `texto` e o alvo como conteúdo.
- `quadro_componentes.codigo`, `quadro_bornes.componente_id` e `marcacao` não têm grant de `update`: renomear mudaria o sentido de ligações confirmadas. Nenhuma tabela tem grant de `delete`.

RLS: componentes, bornes e referências: leitura para `pode_ver_quadro()`. Ligações e textos: admin lê tudo; os demais só `confirmada` com `pode_ver_quadro()`. Escrita só admin.

- [ ] **Step 1: Escrever os testes** com as pessoas de `fichas.db.test.ts` mais `PRODUCAO`. Semear como admin: componentes `AA` e `BB`, bornes `1`, `2`, `12`, uma ligação `fio` e uma `contato` com `fechado_em = '{viagem}'`.

```ts
it('ligação nova nunca nasce confirmada')            // insert com 'confirmada' → situacao 'a_conferir', confirmada_por null
it('técnico e produção não recebem linha nem destino não confirmado') // select * → [] ; depois de confirmar só a 1ª → exatamente [id1]
it('em_conflito e arquivada ficam ocultas para o técnico')
it('cliente, pendente e suspenso não leem nada')     // componentes, bornes, ligacoes, textos, referencias → []
it('visitante é recusado')                           // rejects /permission denied/
it('técnico não cria nem confirma')                  // insert rejects; update returning → 0 linhas
it('confirmar grava quem, quando e a versão')        // confirmada_por = ADMIN, confirmada_por_nome = 'admin', versao 1
it('mudar uma confirmada a tira do ar e preserva o histórico') // update comprimento_cm → 'a_conferir'; técnico []; versoes tem 1
it('observação de conferência não derruba a confirmação')
it('contato sem estado e fio com estado são recusados')        // rejects /check constraint/
it('ramos ocultos: devolve só ids de borne, sem arquivadas')  // técnico: [a,b] pendentes; após arquivar: não
it('ramos ocultos: vazio para cliente e recusado para visitante')
it('ninguém renomeia borne ou componente nem apaga linha')     // admin: rejects /permission denied/
it('texto "o que faz" só chega ao técnico confirmado e cai ao ser editado')
it('nota e histórico só o administrador lê')
```

- [ ] **Step 2:** `node --test tests/quadro.db.test.ts` → FALHA com `relation "public.quadro_componentes" does not exist`.
- [ ] **Step 3:** Escrever a migração conforme as Interfaces.
- [ ] **Step 4:** `npm test` → todos passam, inclusive os antigos.
- [ ] **Step 5:** Commit `automacao.vpsistema.com: banco das telas de produção com aprovação por ligação`.

### Task 2: Caminhos, resposta e busca

**Files:**
- Create: `site/src/lib/quadro/tipos.ts`, `caminhos.ts`, `busca.ts`
- Test: `site/tests/quadro.caminhos.test.ts`

**Interfaces:**
- Produces:

```ts
export type Estado = 'viagem' | 'parado' | 'resgate'
export type Situacao = 'a_conferir' | 'confirmada' | 'em_conflito' | 'arquivada'
export interface Componente { id: number; codigo: string; nome: string; tipo_desenho: 'contatos'|'conector'|'equipamento'|'carga'; niveis: number[]; apelidos: string[] }
export interface Borne { id: number; componente_id: number; marcacao: string; par: number; lado: 0 | 1 }
export interface Ligacao { id: number; borne_a: number; borne_b: number; tipo: 'fio'|'jumper'|'trilha'|'contato'; fechado_em: Estado[]; cor: string|null; secao_mm2: number|null; comprimento_cm: number|null; numero_lista: number|null; situacao: Situacao; confirmada_por_nome: string|null; confirmada_em: string|null }
export const NIVEIS: { numero: number; titulo: string }[]   // 15 títulos da tabela da spec, sem a coluna de caminho

export interface Passo { de: number; para: number; ligacao: Ligacao; aberto: boolean; filhos: Passo[] }
export function caminhos(origem: number, ligacoes: Ligacao[], estado: Estado): Passo[]
export interface Resposta { diretos: Passo[]; passos: Passo[]; incompletos: number[]; semLiberacao: boolean }
export function montarResposta(origem: number, ligacoes: Ligacao[], ocultos: ReadonlySet<number>, estado: Estado): Resposta
export function acharBornes(texto: string, componentes: Componente[], bornes: Borne[]): Borne[]
```

Regras: ligação não tem sentido (vale de `a` para `b` e de `b` para `a`); `arquivada` é ignorada; cada ligação entra uma vez; contato fora do estado entra com `aberto: true` e sem filhos. `diretos` são os passos de primeiro nível que não são `contato`. `incompletos` são os bornes em `ocultos` entre a origem e os alcançados por passo não aberto. `semLiberacao` é `passos.length === 0 && ocultos.has(origem)`. Percorrer em largura, para o ramo direto não aparecer enterrado dentro de um laço.

`acharBornes`: normaliza maiúsculas, espaços e `−`/`–` para `-`. Com dois ou mais termos, o primeiro é código ou apelido do componente e o resto é a marcação exata. Com um termo, devolve todos os bornes com essa marcação; se o termo for um componente, todos os dele.

- [ ] **Step 1: Escrever os testes.** Auxiliar `l(id, a, b, tipo, fechado_em)` cria ligação confirmada.

```ts
it('segue jumper e os dois fios do mesmo borne')      // 1-2 fio, 1-3 fio, 3-4 jumper → alcança 2,3,4
it('contato aberto aparece e o caminho para nele')    // contato {viagem}: em 'parado' aberto true, filhos []
it('trocar o estado refaz o caminho')
it('laço de jumpers termina e não repete ligação')    // 1-2, 2-3, 3-1 → ids visitados sem repetição, 3 passos
it('arquivada não entra')
it('ramo confirmado mais ramo oculto avisa incompleto')       // ocultos {1} → incompletos [1], passos.length 1
it('oculto atrás de contato aberto não é anunciado')          // ocultos só no lado de lá → []
it('borne só com ligação oculta é sem liberação')             // [] + ocultos {1} → semLiberacao true
it('busca "AA 2" não traz o 12')
it('busca aceita apelido, minúsculas e menos tipográfico')
it('marcação solta repetida lista todos os componentes')
it('os 15 níveis estão em ordem')                             // NIVEIS.map(n => n.numero) = 1..15
```

- [ ] **Step 2:** `node --test tests/quadro.caminhos.test.ts` → FALHA (módulo não existe).
- [ ] **Step 3:** Implementar. Os testes importam com extensão `.ts`.
- [ ] **Step 4:** `npm test` → passa.
- [ ] **Step 5:** Commit `automacao.vpsistema.com: caminhos e busca de bornes`.

### Task 3: Acesso aos dados

**Files:**
- Create: `site/src/lib/quadro/dados.ts`
- Test: `site/tests/quadro.dados.test.ts`

**Interfaces:**
- Consumes: tipos da Tarefa 2; tabelas e RPC da Tarefa 1.
- Produces:

```ts
export interface Texto { id: number; componente_id: number|null; borne_id: number|null; texto: string; situacao: Situacao }
export interface Referencia { id: number; nivel: number; tipo: 'desenho'|'manual'; documento: string; pagina: string; descricao: string }
export interface Quadro { componentes: Componente[]; bornes: Borne[]; ligacoes: Ligacao[]; textos: Texto[]; referencias: Referencia[]; ocultos: Set<number> }
export async function lerQuadro(cliente: SupabaseClient): Promise<Quadro>
export async function mudarSituacao(cliente: SupabaseClient, tabela: 'quadro_ligacoes'|'quadro_textos', id: number, campos: { situacao: Situacao; observacao_confirmacao?: string; foto_path?: string }): Promise<boolean>
```

`lerQuadro` pagina cada leitura com `.order('id').range(de, de + 999)` até vir menos de 1000; a RPC também. **Qualquer erro em qualquer leitura lança**: não existe quadro parcial. `mudarSituacao` usa `.select('id')` e devolve `true` só se a linha voltou (negação por RLS não é erro, como em `aprovarFichas`).

- [ ] **Step 1: Testes** com cliente falso:

```ts
it('lê todas as páginas')                       // 2500 ligações → 2500, três chamadas de range
it('falha nos ramos ocultos derruba a leitura') // rpc com error → rejects
it('falha em qualquer tabela derruba a leitura')
it('negação silenciosa conta como não aplicada') // data [] sem erro → false
```

- [ ] **Step 2:** rodar → FALHA. **Step 3:** implementar. **Step 4:** `npm test` → passa.
- [ ] **Step 5:** Commit `automacao.vpsistema.com: leitura completa do quadro, sem resultado parcial`.

### Task 4: Ferramenta de carga

**Files:**
- Create: `site/tools/carga-quadro.ts`
- Test: `site/tests/quadro.carga.test.ts`

**Interfaces:**
- Produces: `export function gerarSql(entrada: unknown): string` e execução `node tools/carga-quadro.ts <entrada.json> <saida.sql>`.
- Formato: `{ componentes: [{ codigo, nome, tipo_desenho, niveis, apelidos?, bornes: [{ marcacao, par, lado }] }], ligacoes: [{ a: "AA 1", b: "BB 1", tipo, fechado_em?, cor?, secao_mm2?, comprimento_cm?, numero_lista?, situacao?, fonte, nota? }], textos: [{ alvo: "AA" | "AA 1", texto }], referencias: [{ nivel, tipo, documento, pagina, descricao? }] }`

O SQL é uma transação que falha se algum `codigo` já existir. `situacao` aceita só `a_conferir` (padrão) ou `em_conflito`; `fonte` é obrigatória. Textos nascem `a_conferir`. Escapar aspas.

- [ ] **Step 1: Testes** (dados inventados, aplicados no PGlite):

```ts
it('carrega componentes, ligações, notas, textos e referências')
it('nada entra confirmado, e o técnico não vê ligação alguma')
it('pedir "confirmada" é recusado')                       // gerarSql lança /confirmada/
it('borne inexistente, repetido ou sem fonte é recusado')  // lança citando o item
it('aspas no texto não quebram o SQL')
it('repetir a carga é recusado e não duplica')
```

- [ ] **Step 2:** rodar → FALHA. **Step 3:** implementar. **Step 4:** `npm test` → passa.
- [ ] **Step 5:** Commit `automacao.vpsistema.com: ferramenta de carga do quadro`.

### Task 5: Telas do técnico

**Files:**
- Create: `site/src/pages/producao/Guarda.tsx`, `Niveis.tsx`, `Nivel.tsx`, `TelaBorne.tsx`, `DesenhoComponente.tsx`, `Caminhos.tsx`
- Modify: `site/src/App.tsx` (rotas dentro do `Layout`), `site/src/components/Layout.tsx` (item "Produção" para `tecnico`, `producao`, `admin`)

**Interfaces:**
- Consumes: `lerQuadro`, `montarResposta`, `acharBornes`, `NIVEIS`.
- Produces: rotas `/producao`, `/producao/nivel/:numero`, `/producao/borne/:id?estado=viagem`; `DesenhoComponente({ componente, bornes, ligacoes, estado, marcados, admin, aoEscolher })`.

Comportamento:
- `Guarda` redireciona outros papéis para `/assets`. Carrega o quadro ao entrar em cada rota (sem cache entre navegações), mostra "Carregando…", e em erro mostra só `Não foi possível carregar. Tente novamente.` com botão.
- `Niveis`: campo de busca e os 15 níveis em ordem; nível sem componente cadastrado mostra "em preparação" e não abre. Mais de um resultado na busca: lista para escolher; nenhum: "Borne não encontrado."
- `Nivel`: um `DesenhoComponente` por componente do nível; bornes são botões.
- `TelaBorne`, nesta ordem: aviso fixo; seletor de estado (padrão `viagem`, guardado na URL); resposta grande `AA 1 → BB 1 e BB 12`; para confirmadas, "Confirmado por X em data", cor, seção e comprimento; texto "o que faz" do borne e do componente; desenhos da origem e de cada destino direto, com bornes marcados; "Todos os caminhos"; três abas: "Como está montado" (padrão, contém o que foi descrito), "Desenho do fabricante" e "Manual e catálogo" (referências dos níveis do componente: documento, página, descrição; sem arquivo; a primeira com o rótulo "Referência do fabricante, não é a montagem VerticalParts").
- Em cada borne de `incompletos`: `Caminho incompleto` e o texto exato. Com `semLiberacao`: só o texto exato no lugar da resposta.
- Sem passo nem oculto: "Nenhuma ligação cadastrada neste borne."
- Para admin, cada trecho mostra a situação; linha cheia = confirmada, tracejada = demais.
- `DesenhoComponente`: uma linha por `par`, lado 0 à esquerda. Só desenha contato (aberto ou fechado no estado) ou jumper entre os dois lados se a ligação vier nas linhas recebidas.
- `Caminhos`: lista recuada; cada trecho diz o tipo ("fio nº N", "JUMPER", "trilha da placa", "contato fechado", "contato aberto, o caminho para aqui"); cada borne é botão.

A lógica já está testada nas Tarefas 2 e 3; aqui a prova é a tela.

- [ ] **Step 1:** Implementar telas, rotas e menu.
- [ ] **Step 2:** `npm run build` → sem erros. `npm test` → passa.
- [ ] **Step 3:** Conferir no navegador, em 375 px e no tamanho normal, com um arreio temporário no diretório de rascunho que entrega um `Quadro` inventado (não commitar). Verificar: resposta, dois destinos, jumper, troca de estado, `Caminho incompleto`, `semLiberacao`, erro de carga, busca com vários resultados, sem rolagem horizontal.
- [ ] **Step 4:** Commit `automacao.vpsistema.com: telas de produção para o técnico`.

### Task 6: Conferência do administrador

**Files:**
- Create: `site/src/pages/producao/Conferencia.tsx`, `site/supabase/migrations/20261130000002_quadro_fotos.sql`
- Modify: `site/tests/db.ts` (incluir no `BASE` o mínimo de `storage.buckets`, `storage.objects` com RLS), `App.tsx`, `Layout.tsx` (item "Conferência" só admin)
- Test: acrescentar em `site/tests/quadro.db.test.ts`

**Interfaces:**
- Consumes: `lerQuadro`, `mudarSituacao`.
- Produces: rota `/producao/conferencia`; bucket privado `quadro-fotos`, em que só admin grava e lê.

Tela: lista por nível e situação, com busca; cada linha mostra os dois bornes, tipo, dados do fio, fonte e nota. Ações: "Confirmar" (observação e foto opcionais; `window.confirm` com o texto `Confirmar AA 1 ↔ BB 1? Passa a aparecer para o chão de fábrica.`), "Marcar conflito", "Voltar a conferir", "Arquivar"; editar cor, seção, comprimento, número, bornes, tipo e estados; criar ligação. Textos "o que faz": editar e confirmar. **Sem confirmação em lote**: cada ligação é conferida no quadro uma a uma. Se `mudarSituacao` devolver `false`: "A alteração não foi aplicada." Falha no envio da foto: não confirma.

- [ ] **Step 1:** Teste `fotos: só o administrador grava e lê, e o bucket é privado` (public = false; técnico e visitante não leem `storage.objects` do bucket).
- [ ] **Step 2:** rodar → FALHA. **Step 3:** migração e stub; depois a tela.
- [ ] **Step 4:** `npm test` e `npm run build` → passam. Repetir a conferência no navegador com o arreio: confirmar, conflito, negação, criar e editar.
- [ ] **Step 5:** Commit `automacao.vpsistema.com: tela de conferência das ligações`.

### Task 7: Carga real dos níveis 1 a 3 e ativação

**Files:**
- Create **fora do repositório**: `C:\dev\SitesProjetos\OpenECraft\conteudo\quadro-niveis-1-3.json` e o SQL gerado ao lado.

**Interfaces:**
- Consumes: formato da Tarefa 4; `C:\dev\SitesProjetos\Conhecimento_Claude\ArquivosParaTratar\Lista de fios.xlsx` (somente leitura); folhas /8 e /9 do diagrama oficial.

Onze componentes: XA, QF, QFB2, QFB3, TA, INV, DBR, SW, FX, M1, XPE (níveis conforme a spec). 38 ligações:

| Grupo | Origem | Quantidade |
|---|---|---|
| Fios da lista (coluna "Fio" do apêndice A): 80-87, 97-102, 115-119 e 124 | lista | 20 |
| Fio 22, cadastrado como `jumper` | lista e /9 | 1 |
| Contatos: QF (3, fechados nos três estados), SW (3, `viagem`), FX 21-22 e 31-32 (2, `parado` e `resgate`) | /9, /17 e capítulo 3 | 8 |
| Resistor: INV (+) e PB ao DBR | /9 | 2 |
| TA U/V/W → XA U/V/W → motor | /9 | 6 |
| Terra do motor | /9 | 1 |

Tudo `a_conferir`, com `fonte` por ligação. Notas obrigatórias: fios 83 a 85, "o desenho passa pelo filtro EMC e pelo TA; a lista liga direto"; fio 118, `em_conflito` (o apêndice A registra divergência no borne do QFB2); estados dos contatos, "deduzidos do funcionamento; conferir"; QF "considerado ligado". fios 80 a 85 e 100 a 102, "lista 6 mm²; o guia indica 4 mm² para 7,5 kW: conferir terminal e torque". Textos "o que faz" apenas do que o capítulo 3 afirma, `a_conferir`. Referências: folhas /8 e /9; guia EN-B00 páginas 23 a 30.

- [ ] **Step 1:** Montar o JSON lendo a planilha e conferindo cada fio na imagem das folhas /8 e /9. Não completar o que não estiver nas fontes: registrar a dúvida na `nota`.
- [ ] **Step 2:** Gerar o SQL; aplicá-lo no PGlite com as migrações, por um script no rascunho. Esperado: 11 componentes, 38 ligações, 0 confirmadas, técnico vê 0 ligações, repetir é recusado. Com tudo confirmado nessa base descartável: de `XA R` chega-se a `INV R`; de `INV U` chega-se ao motor, com o ramo do FX.
- [ ] **Step 3:** Entregar ao Gelson a relação das 38 ligações com fonte e nota. `git status` não pode mostrar o JSON nem o SQL.
- [ ] **Step 4: Parar e pedir a decisão do Gelson** sobre a ativação, nesta ordem, cada item com o seu "sim": (a) aplicar as duas migrações no Supabase real, depois conferir os avisos de segurança do projeto; (b) aplicar a carga; (c) push e PR; (d) merge, que publica o site. O código não vai à `main` antes de (a): as telas falhariam. Antes de (c), lembrar que o repositório é público e que spec e plano vão junto.
- [ ] **Step 5:** Plano de volta, se algo sair errado: reverter o merge tira as telas; arquivar as ligações tira o conteúdo do ar na hora. As tabelas ficam.
