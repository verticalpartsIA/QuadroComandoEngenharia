# Checklist de montagem do quadro de comando com etiquetas e folha A4: desenho

Data: 2026-12-08 · Status: **rascunho para aprovação do Gelson** · Nenhum código foi escrito.
Pasta de trabalho: `C:\dev\SitesProjetos\QuadroComandoEngenharia-deploy-2a25195`, branch `claude/quadro-checklist-etiquetas`, partindo da `main` (`2d35b1c`).

Legenda: **[Gelson]** = decidido por ele na conversa. **[Minha decisão]** = proposta minha, ele pode trocar.

## 1. Intenção e porquê

A VerticalParts fabrica quadros de comando de elevador (e as fiações que saem deles). Hoje, o que se cola, liga e confere na bancada depende de planilhas que circulam no chão de fábrica e que o Gelson acredita ter erros copiados de uma para outra. O erro que ele quer eliminar é a **etiqueta não bater com a realidade**.

A ideia central **[Gelson]**: *a etiqueta guia a montagem*. Cada etiqueta colada é um passo feito. O checklist, a etiqueta e o documento final são a mesma coisa vista de três jeitos.

O site é a **versão 1 de um acervo que aprende**: a bancada anota o que mudou, a Engenharia decide se aquilo vale "de agora em diante" e, se valer, nasce uma nova versão que entra em produção.

## 2. Quem usa e o que cada um faz

| Quem | O que faz no site |
|---|---|
| **Engenharia** | Faz a "entrevista" do pedido, imprime checklist e etiquetas, flega no site o que a bancada fez no papel, imprime a folha final, mantém os dados oficiais, lê as observações e decide quando publicar uma nova versão. |
| **Montador de bancada** | Recebe o checklist e as etiquetas impressos e flega a caneta no papel enquanto monta. Não usa o site. |
| **Técnico de campo** | Abre a caixa de cabos, lê a folha A4 assinada e sabe dizer, **pelo código da peça**, o que faltou. |

**Em produção, só a Engenharia usa o site, com login obrigatório** **[Gelson]** (seção 9). O perfil de operador da Bancada não é usado na v1. Quem monta e quem confere assinam a folha impressa.

## 3. Objetivos, não objetivos e anti-objetivos

**Objetivos**
1. A Engenharia cadastra um pedido e o site gera sozinho a lista do que entra naquele quadro.
2. Imprimir: (a) o checklist em A4, (b) as etiquetas na Zebra, (c) a folha A4 final assinada.
3. Cada item do checklist tem **tag, descrição e código de peça**.
4. Cada checklist tem campo de **observação**, e observações viram aprendizado (seção 7.7).
5. Visual bonito, intuitivo, sem cara de site genérico de IA, usado pela Engenharia em computador e tablet.
6. **Calculadora de cabos** (de manobra) dentro do site, reaproveitando a que já existe no hub (seção 7.9) **[Gelson]**.
7. **Impressão seletiva** de etiquetas por bloco ou item, e edição das etiquetas (seção 7.5) **[Gelson]**.

**Não objetivos desta versão** **[Gelson]**
- Fiações **externas** ao quadro: poço, caixa de corrida e caixa de inspeção do poço (virão depois, com o mesmo molde). A fiação **interna** do quadro e a **botoeira de inspeção** que vai dentro dele **entram** na v1 (seção 7.5).
- Perguntas de origem e destino de qualquer ligação, normas brasileiras, diagramas interativos.
- Assistente de IA e RAG.
- SSO com o portal `vpsistema.com` (tarefa separada, no final).

**Anti-objetivos** (seria fracasso mesmo funcionando)
- Copiar dado de planilha do chão de fábrica: **[Gelson]** só a documentação oficial dos fabricantes alimenta o catálogo.
- Imprimir uma etiqueta que não corresponde a uma peça real do quadro.
- Mudar o que um pedido já em andamento tem que fazer (o pedido fixa a revisão, ver 7.7).
- Mencionar outras empresas ou produtos no site **[Gelson]**.

## 4. Restrições

- **Local:** continuar na pasta do repositório `QuadroComandoEngenharia`, aproveitando o que já existe **[Gelson]**.
- **Hospedagem:** a Hostinger compartilhada atual, com publicação automática da `main` (Vite, Node 22). Sem servidor próprio.
- **Impressora:** Zebra, etiqueta de **25 × 15 mm, 4 por linha** **[Gelson]**. A ZT230 de 300 dpi tem 104 mm úteis: 4 × 25 mm mais 3 intervalos cabem (cerca de 103 mm). A conferir na impressora real.
- **Dados:** podem usar tudo do OpenECraft **[Gelson]**. Não usar as planilhas do chão de fábrica.
- **Segurança até o SSO:** ver seção 9. Sem login, nenhum dado real de cliente ou obra deve ir para o site publicado.

## 5. O que já existe e será aproveitado

| Origem | O que é | Como entra |
|---|---|---|
| **Bancada Digital** (esta pasta, `site/`) | React + TypeScript + Vite, Supabase `vpquadrocomando`, perfis (engenharia e operador), ordens, 5 etapas, revisão fixa por execução, checklist, foto, desvios, QR Code. Hoje abre em **modo demonstração sem login**, com dados só no navegador (`demo.ts`). | É a base. O modo sem login já existe. |
| **OpenECraft** (`C:\dev\SitesProjetos\OpenECraft`) | Acervo de fabricantes (82 documentos), lista de materiais em CSV, 126 fios do modelo de conexões em JSON, desenhos de chicote, etiquetas da caixa de inspeção. | Fonte dos dados do catálogo. Não é git: **não tem backup**. |
| **Esquema oficial ZL 19061867** (51 folhas) | A "Parts list" (folhas /3 e /3.a) dá o **tag**, o local e o significado de cada dispositivo. | Fonte oficial dos nomes das etiquetas **[Gelson]**. |
| **Esquema JH 19061867** (97 folhas, gabinete de 3ª geração) | Outra família de quadro, com `SZ`, `QF1/QF2` e botoeira de inspeção. | Também verdadeiro **[Gelson]**: cada variante aponta para o diagrama que lhe corresponde. |
| **Lista de materiais QDC (CSV)** | 4 variantes (7,5 e 15 kW, 220 e 380 V, MRL), cerca de 290 linhas cada, com **código VPMP**, marcada FIXO ou VARIÁVEL. | Fonte dos códigos de peça. |
| **Módulo de etiquetas do hub** (`010_GestaoImportacao`: `src/etiquetas-impressoras.js`, `etiquetas-calc.js`) | Impressão Zebra pelo navegador: Zebra Browser Print em `localhost:9101` (https) ou `9100`, ZPL II, perfis de impressora, plano B pelo diálogo do navegador. | Referência de como imprimir. |
| **`C:\dev\ZebraImpressora`** | `ponte-usb-zebra.ps1` (ponte local USB com CORS, portas 9100/9101), ZPLs de 50×30 mm em 300 dpi, scripts do spooler. | Segunda referência, a que roda hoje na bancada. |
| **Hub: calculadora de cabos** (`010_GestaoImportacao`, `src/calculadora-cabo-manobra-calc.js`, tela `calculadora-cabos.jsx`) | Regra pura, sem tela e sem banco, decidida pelo Gelson em 06/11/2026: curso, seio, cabine e extra (MRL ou MR) até o total a comprar. | Reaproveitada na v1 (7.9). |
| **Hub: motor de lista de materiais do quadro** (`src/quadro-comando-bom-engine.js`) | Monta o BOM do quadro e chama a calculadora de cabos. | **Não lido ainda.** O construtor confere antes de duplicar lógica (7.9). |

## 6. Abordagens consideradas

**A. Evoluir a Bancada que já está no ar (escolhida [Gelson])**
Entra uma entrevista do pedido, o catálogo curado, a geração de checklist, etiquetas e A4. Reaproveita checklist, foto, desvios, QR Code e a estrutura de ordens, num só endereço.
Custo: a Bancada hoje parte de procedimentos cadastrados à mão; aqui os itens vêm de dados oficiais. Isso pede uma camada nova de "variante".

**B. Site novo e separado, só com dados do OpenECraft**
Mais liberdade, mas refaz checklist, foto e desvio e exige segunda hospedagem. Descartada.

**C. Retomar a plataforma QCE antiga (FastAPI, Docker, RAG)**
Pesada e incompatível com a hospedagem compartilhada. Os dados dela (falhas, conhecimento) ficam para uma fase futura.

**Impressão das etiquetas** (decisão técnica **[Minha decisão]**, sujeita a teste na bancada)
1. **Preferida:** o site gera **ZPL II** e envia pela ponte local que já existe na bancada (Browser Print ou `ponte-usb-zebra.ps1`), como o módulo do hub.
2. **Plano B universal:** PDF com uma página por linha de etiquetas (4 × 25×15 mm), pelo diálogo de impressão do sistema.
3. A escolha entre 1 e 2 depende do teste na Zebra real (ver seção 10).

## 7. O desenho

### 7.1 Família de variantes **[Gelson]**
Um quadro é definido por:
- **Casa de máquinas:** com ou sem (MR ou MRL).
- **Tensão:** 220, 380 ou 440 V.
- **Potência:** 7,5, 15 ou 30 kW, ou personalizada (menor ou maior).

O mais vendido é **7,5 kW / 220 V**. Cada variante aponta para o diagrama oficial (ZL, JH ou outro) e para a sua lista de peças. Dois ou mais diagramas são verdadeiros ao mesmo tempo.

### 7.2 Entrevista do pedido **[Gelson]**
A Engenharia **digita** número do pedido, cliente, obra, tensão e potência (e com ou sem casa de máquinas). Não se herda do Omie, porque os dados de venda podem estar errados. Só depois de preenchida a entrevista o site gera o que precisa gerar.

### 7.3 Catálogo curado
O catálogo é um conjunto de dados versionado, montado a partir de fonte oficial e **conferido item a item pela Engenharia** antes de valer:
- **Item:** tag oficial, descrição, local, código de peça (VPMP), quantidade, se é fixo ou depende de variável, e folha do esquema.
- **Tudo recebe etiqueta, sem exceção** **[Gelson]**, inclusive o próprio quadro e todo o conteúdo (peças, disjuntores, contatores, fios, caixa de inspeção com seus 8 botões e 17 blocos, 34 fios).
- **Etiqueta do quadro (variável):** número do pedido, endereço de destino, tensão e potência.
- Onde a fonte não traz o código de peça (a lista de 126 fios, por exemplo), o campo fica marcado como **pendente** e **bloqueia a impressão final** até alguém preencher.

### 7.4 Checklist e a folha A4 **[Gelson]**
1. A Engenharia escolhe o pedido e imprime o **checklist** em A4 mais as **etiquetas** (tudo ou por bloco).
2. Na bancada, o montador flega a caneta: cada etiqueta colada é um item feito.
3. Terminado, a Engenharia flega no site o que foi feito no papel e imprime a **folha final**. Alguém assina. Ela fica dentro do quadro (ou da caixa de cabos).
4. A folha tem: pedido, variante, itens com tag e código de peça, observações, campos "Montado por", "Conferido por" e data, **instruções de autotuning na obra** e **procedimentos**. O autotuning é feito **em campo, depois que o técnico solta o peso na máquina** **[Gelson]**, então esse bloco é um guia de campo.
5. Em campo, o técnico confere pelo papel e identifica a peça faltante pelo código.

### 7.5 Etiquetas **[Gelson]**

Impressora Zebra, etiqueta de **25 × 15 mm, 4 por linha**, para componentes e fios. Três famílias:

1. **Componente.** Texto na **vertical**, em até duas linhas. Exemplo: a placa `MCTC-KCB-B4A` tem o seu espaço no quadro e a sua etiqueta de componente.
2. **Fio, em formato de bandeira.** O fio é etiquetado nas duas pontas. O texto fica **na vertical nas extremidades** da etiqueta e o miolo traz o nome do outro lado. Desenhando `|` para o borne escrito na vertical e `----` para o componente:
   `|` KY4:12 `|` **KCB-B4A** `|` KY4:12 `|`, isto é, `|----|` com `KY4:12` nas extremidades e `KCB-B4A` no miolo.
   Na ponta da **botoeira de inspeção** o fio recebe o borne de lá, por exemplo `CIS1:1` (o fio que entra no borne 1 do bloco CIS1).
3. **Quadro.** Etiqueta grande com pedido, destino, tensão e potência. Hoje é **150 × 150 mm**; quando acabar o rolo, passa a **100 × 100 mm**. O desenho é **parametrizável**: qualquer tamanho serve, e escolher 100 × 100 reorganiza tudo para caber.

**Blocos flegáveis e impressão seletiva.** Os itens se agrupam em **blocos** (por exemplo: Botoeira de inspeção, placa KCB-B4A, contatores). Na hora de imprimir a Engenharia escolhe **só um bloco** (as etiquetas da botoeira saem separadas) ou **tudo**. Dentro de um bloco pode marcar só algumas etiquetas, para **não imprimir N etiquetas para aproveitar uma**. Reimprimir uma etiqueta isolada também é possível.

**Edição.** O conteúdo de uma etiqueta pode ser trocado e a etiqueta pode ser removida, sempre com o campo **observação**. Quando houver login, qualquer usuário logado pode fazer essa mudança. Mudança feita no pedido não altera o catálogo; para virar regra, segue a seção 7.7.

### 7.6 Visual **[Gelson]**
Direção **B**: fundo claro, azul-petróleo, cartões arredondados, etapas na lateral (Dados, Montagem, Fiação, Conferência, Folha final), selos de "Feito" e "Falta", anel de progresso e um aviso do que a bancada anotou. **Não citar outras empresas ou produtos no site nem na documentação.** Meta: bonito, intuitivo, sem cara genérica de IA, legível em tablet e com letras e botões grandes.

### 7.7 Aprendizado e versões **[Gelson]**
- Cada checklist tem um campo **Observação**, por item e geral, **também nos itens que vêm da lista de materiais**: sempre há mudanças **[Gelson]**.
- A Engenharia vê as observações e responde a uma pergunta: *mudou algo, e vai ser assim de agora em diante?*
  - **Não:** a observação fica só no histórico daquele pedido.
  - **Sim:** vira uma **nova revisão** da variante, que entra em produção.
- Um pedido **fixa a revisão** com que foi aberto, como a Bancada já faz com os procedimentos. Mudar a revisão não altera pedidos em andamento.
- O aviso "a bancada anotou isto" aparece quando várias observações apontam para o mesmo item **[Minha decisão]**.

### 7.8 Escopo da versão 1 **[Minha decisão]**
1. Primeiro a variante **7,5 kW / 220 V / MRL**, que é a que mais sai.
2. Depois as outras três que já têm lista (15 kW/220 V, 7,5 kW/380 V, 15 kW/380 V).
3. Depois 440 V, 30 kW, com casa de máquinas e potências personalizadas, quando houver lista.

### 7.9 Calculadora de cabos **[Gelson]**
Reaproveita a regra do hub (`calculadora-cabo-manobra-calc.js`, conta decidida pelo Gelson em 06/11/2026, **sem mudar a conta**). Entradas: tipo (MRL ou MR), paradas, piso a piso, profundidade do poço, overhead, margens. Saída: curso, seio, cabine, extra, total e quantidade a comprar (metros inteiros, arredondados para cima). Ajuda a Engenharia a dimensionar os pedidos de potência ou configuração fora do padrão. Antes de copiar lógica, o construtor lê o `quadro-comando-bom-engine.js` do hub, que já chama essa conta, para não duplicar nem divergir.

## 8. Dados e estrutura (direção para o construtor)

- Novo conceito de **variante** com **revisões** e **itens**, e de **pedido** que fixa a revisão. A tabela `orders` da Bancada (`code`, `model`, `step`) e as execuções e desvios continuam valendo; o pedido ganha tensão, potência, casa de máquinas, cliente, obra e a revisão da variante.
- Carga do catálogo por script a partir do OpenECraft, com relatório do que ficou pendente.
- Persistência durante o desenvolvimento: ver seção 9.

## 9. Acesso e publicação **[Gelson]**

- **Durante o desenvolvimento:** sem tela de login. Em `localhost` entra direto. Tudo público no GitHub e no site até terminar.
- **No final:** **login obrigatório, ninguém entra sem ele.** O site é usado **só pela Engenharia**. O login será o **SSO com o portal `vpsistema.com`**, tarefa separada, feita por último.
- **Com login, os dados são compartilhados** (banco Supabase com sessão obrigatória), para pedidos, observações e revisões valerem em qualquer tela da Engenharia.
- **Ponto de atenção [Minha decisão]:** enquanto o site estiver público e sem login, ele mostra só dados de demonstração e do catálogo oficial. **Nenhum dado real de cliente ou obra** entra antes do login. O Gelson ainda não confirmou esse ponto.

## 10. O que fica para o construtor

- Modelagem exata das tabelas e da migração.
- Como mapear cada tag da Parts list (ZL e JH) ao código VPMP e à variante.
- Geração do ZPL e do PDF; teste na ZT230 real (largura de 4 colunas em 300 dpi, margem e intervalo).
- Estrutura dos componentes e do CSS, os testes e a organização do código.
- Ordem de montagem dentro do checklist, conforme o Livro Rev. 12 (a "ordem de montagem oficial" decidida em 15/11/2026).

## 10.1 Decisões minhas depois da leitura do revisor **[Minha decisão]**

1. **Conferência do catálogo:** acontece **fora do site**, antes da carga por script. Cada item guarda "conferido por" e data. Não há tela de curadoria na v1.
2. **Catálogo:** arquivos versionados no próprio repositório (um por variante e revisão). Isso dá histórico e revisão grátis, e a aprovação passa pelo GitHub.
3. **Código de peça pendente:** o checklist e as etiquetas imprimem com a marca visível **PENDENTE**. Só a **folha final assinada** fica bloqueada enquanto houver código pendente, porque é ela que o técnico de campo usa.
4. **Textos de autotuning e procedimentos:** a folha final reserva o bloco; sem texto aprovado ele sai marcado **PENDENTE** e conta como pendência da folha final, como no item 3.
5. **Etiquetas de 25 × 15 mm:** *componente* = tag, descrição curta e código de peça; *quadro* = pedido, destino, tensão e potência; quantidade N gera N etiquetas; a ordem de impressão segue a ordem do checklist, 4 por linha. Mostro um mockup antes de implementar.
6. **Variante personalizada:** a v1 oferece só as variantes que têm lista. Pedido personalizado fica bloqueado com aviso até a Engenharia montar a lista a partir da variante mais próxima.
7. **Fios internos do quadro** entram na v1 (7.5). A fonte deles (a aba "Ligações fio a fio" do OpenECraft e o esquema ZL) o construtor confere contra o ZL antes de gerar etiquetas. A lista de 126 fios do modelo de conexões fica fora por ora.
8. **Desempate** quando a Parts list e a lista de materiais divergirem: decide o Gelson. A observação de cada item registra a divergência.

## 11. Riscos e pendências conhecidas

1. **Dois esquemas (ZL e JH)** com tags e dispositivos diferentes. Para **7,5 kW / 220 V / MRL vale o ZL** **[Gelson]**; para as demais variantes é preciso decidir qual vale, e conferir a análise da botoeira (gerada por outra ferramenta em 07/12) que aponta divergências entre foto, etiqueta e esquema (por exemplo "AÇÃO/FREIO" ser o `RTB`).
2. **Códigos de peça por tag:** a Parts list dá tags; o CSV dá códigos VPMP; a ligação entre os dois ainda não existe.
3. **Variantes sem lista:** 440 V, 30 kW, com casa de máquinas, potências personalizadas.
4. **Conteúdo de autotuning e procedimentos** do A4: vêm dos manuais do OpenECraft e do Livro; falta a Engenharia aprovar o texto.
5. **Impressão Zebra** em 25×15 mm, 4 colunas: não testada.
6. **Sem backup:** os 308 arquivos locais da pasta `QuadroComandoEngenharia` original e a pasta `OpenECraft` não têm cópia no Git.

## 12. Respostas do Gelson aos pontos em aberto

1. **Fonte da variante principal:** o esquema **ZL** vale para 7,5 kW / 220 V / MRL. A lista de materiais em CSV pode ser a fonte dos códigos de peça, **sempre com o campo observação**. Desempate: ver 10.1, item 8.
2. **Fios internos do quadro:** **entram na v1**, como etiquetas em bandeira (7.5). A botoeira de inspeção é um **bloco flegável**, impresso separado ou junto com tudo.
3. **Onde ficam os dados:** haverá **login obrigatório no final**, e o site é **só da Engenharia**; os dados ficam compartilhados com sessão (seção 9). A decisão de manter dados reais fora do site enquanto ele estiver público continua minha proposta, ainda sem confirmação.

## 13. Estado da entrega (branch `claude/quadro-checklist-etiquetas`)

- Entregue: variantes e catálogo (validação, revisão fixa por pedido), montador do catálogo a partir do CSV e do ZL, entrevista do pedido, checklist por bloco com observações e avisos, folha A4 com bloqueio por peça pendente, modelo de etiquetas (seleção por bloco/id, edição e remoção), aprendizado com nova revisão, calculadora de cabos e casca visual no padrão VP Design System.
- Pendente: ZPL, impressão (Browser Print e plano B) e tela de Etiquetas (aguardam mockup e teste na Zebra); catálogo real conferido; login SSO e banco; autotuning e procedimentos aprovados.
