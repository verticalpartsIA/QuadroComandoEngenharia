# Telas de Produção de Quadro de Comandos — desenho

- **Data:** 2026-11-30
- **Solicitante e aprovador:** Gelson Simões
- **Estado:** aprovado pelo Gelson em 2026-11-30, incluindo a hierarquia e a ordem de entrega. Plano em
  `docs/superpowers/plans/2026-11-30-telas-producao-forca.md`. Nada foi programado no site.

## Objetivo
No chão de fábrica, o técnico escolhe um borne e recebe a resposta: onde liga, por onde o caminho segue,
o desenho do componente com o borne marcado e o que aquilo faz. Vale a **montagem real da VerticalParts**,
que difere do desenho do fabricante.

**Fracasso, mesmo funcionando:** mostrar como liberado algo não conferido; esconder um ramo (jumper ou segundo
fio); desenho e resposta discordarem.

**Fora desta etapa:** outras variantes (15 kW, 220 V), outros componentes além dos citados em "Primeira entrega",
edição visual de desenhos, uso sem internet, respostas geradas por IA.

## O que o Gelson já decidiu
- Aprovou o visual da proposta (bornes como botões, resposta grande, três vistas) e quer o mesmo padrão em tudo.
- Clicar num borne mostra o desenho do componente de destino com o borne aplicado.
- Havendo jumper, mostrar **todos** os caminhos.
- Vale para todos os desenhos. Clicar num bloco WEG (ex.: SZS2, borne 3 ou 4) leva às respostas e ao que ele faz.
- Fazer passo a passo.
- Fontes: diagrama oficial 19061867-ZL e o guia NICE3000new EN-B00, com as alterações da VerticalParts.
- Blocos SZS: bornes 1-2 NF, 3-4 NA.
- Confirmado no quadro: **ERB ZQ2- vai à contatora BY, borne 6.**

## Abordagens
| Abordagem | Ganha | Perde |
|---|---|---|
| **A. Um cadastro de ligações; resposta, caminhos e desenhos saem dele (escolhida, proposta minha)** | Corrigir uma vez corrige tudo; jumpers aparecem sozinhos | Os desenhos são esquemáticos, padronizados |
| B. Um desenho feito à mão para cada borne | Desenho com a aparência que quiser | Centenas de desenhos; ficam desatualizados e discordam da resposta |
| C. Marcar por cima das páginas do PDF oficial | Rápido de começar | O PDF não mostra o que a VerticalParts mudou |

Onde guardar: **no banco, com aprovação** (proposta que fiz e que acompanha o visual aprovado). A alternativa, no
código, deixaria ligações e documentos legíveis sem conta aprovada e sem aprovação por ligação.

## Como funciona

### Cadastro
- **Componente:** código (ERB, SZS2, BY, SW, KY9…), nome, tipo de desenho (bloco de contato, contatora, conector,
  equipamento, bobina), "o que faz".
- **Borne:** componente, marcação, par e posição no desenho, "o que faz" (opcional).
- **Ligação** entre dois bornes, de um destes tipos:
  - `fio` (cor, seção, comprimento, número na lista);
  - `jumper`;
  - `trilha` (dentro da placa);
  - `contato` (em quais estados está fechado).
- **Estado do quadro:** "Em viagem" (SW e BY ligadas, SZS sem acionar) e "Resgate" (SW e BY desligadas, SZS
  acionados). Com a cabina parada e energizada, SW e BY abrem: um terceiro estado, "Parado", entra junto.
- Bobinas, resistores e diodos são **cargas**: o caminho termina neles.
- **Situação** de cada ligação: `a_conferir`, `confirmada`, `em_conflito`. Confirmada guarda quem, quando,
  observação e foto opcional. Alterar a ligação volta para `a_conferir` e preserva o histórico.
- Só o administrador confirma. Os textos "o que faz" (de componente ou borne) têm a mesma situação e a mesma
  aprovação; sem ela, o técnico não os vê. O desenho do componente pode listar os bornes, mas só mostra ligação,
  jumper ou contato confirmado.

### Tela
1. Escolha do componente e do borne, por botão ou busca ("ERB ZQ2-", "SZS2 3").
2. Resposta direta: borne → destino(s). Com mais de um fio no borne, todos aparecem juntos.
3. Desenho do componente de origem e de cada destino direto, com os bornes marcados.
4. "Todos os caminhos": segue fios, jumpers, trilhas e contatos fechados, ramo por ramo, até acabar, chegar a uma
   carga ou a um contato aberto (que é mostrado como "aberto aqui"). Não repete ligação, mesmo com laço.
5. Seletor de estado. Trocar o estado refaz os caminhos.
6. Clicar em qualquer borne mostrado leva à tela dele.
7. "O que faz".
8. Três vistas: Como está montado (abre primeiro), Desenho do fabricante (folha original, rotulada como referência)
   e Manual e catálogo (documento e página).
9. Aviso fixo de segurança: alimentações e bateria da ERB desligadas, 10 minutos, ausência de tensão confirmada.

### Quem vê o quê
- **Produção e técnico:** só ligação `confirmada`. No primeiro trecho não confirmado, o caminho para com
  "Daqui em diante não está liberado. Chame o responsável", **sem mostrar o destino**. Um borne sem nenhuma ligação
  confirmada diz o mesmo. Se houver ramo não liberado, a tela avisa que o caminho está **incompleto**.
- **Administrador:** vê tudo, com a situação de cada trecho, confirma e edita.
- **Cliente e conta não aprovada:** nada destas telas.
- A regra vale **no banco** (RLS), como nas fichas: o dado não liberado não chega ao navegador do técnico. Isso
  inclui o destino, os metadados do fio e o texto "o que faz", que também precisa de aprovação.
- Documentos e fotos ficam em armazenamento privado, nunca em `site/public`.

## Hierarquia de navegação
Ordem pedida pelo Gelson: entrada RST → inversor → saída UVW → placa em cima do inversor → seguir o guia, somado
ao diagrama. Os níveis 1 a 4 são essa ordem; do 5 em diante, o encaixe é proposta minha.
"Folha /N" = diagrama 19061867-ZL (página PDF N+2). "Guia" = EN-B00, páginas PDF.

| Nível | Tela | Caminho principal (elevador sem casa de máquinas) | Diagrama | Guia |
|---|---|---|---|---|
| 1 | Entrada de força | XA R/S/T → QF 1/3/5 → QF 2/4/6 → filtro EMC e TA → inversor R/S/T; ramais QFB2 (depois do QF) e QFB3 (antes do QF); PE | /7 (com casa de máquinas, referência), /8, /9 | 23-30 |
| 2 | Inversor NICE-L-C-40XX | R/S/T, (+) e PB ao resistor de frenagem, (-) sem ligação, PE | /9 | 23-32 |
| 3 | Saída ao motor | U/V/W → SW 1/3/5 → SW 2/4/6 → TA U/V/W → XA → motor; FX no motor síncrono | /9, /17 | 25-29 |
| 4 | Placa MCB-C3, sobre o inversor | CN1, CN9 (entradas), CN2 → KY1, CN7/CN11/CN13 (relés), CN3, CN4, CN5, CN8, CN12, LEDs, cabo de 40 vias → KCB | /16, /20 | 33-39 |
| 5 | Cartão PG e encoder | PG-E no J12; CN1 → encoder; PT1 do motor | /9 | 46-50 |
| 6 | Alimentação de comando | Disjuntores, transformador, PCB-D1 | /10, /11, /12 | — |
| 7 | Placa KCB-B4A | Conectores, fusíveis, X e Y | /21, /20 | — |
| 8 | Contatores e freio | SW, BY, FX, realimentações, bobinas | /17, /13 | — |
| 9 | Segurança e inspeção | Botoeira, bypass, UCMP, detecção de alta tensão, cadeia, limitador | /14, /15, /16, /18, /19, /22 | 92 |
| 10 | Resgate | ERB-A1 e SZS1 a SZS5 | /23 | — |
| 11 | Caixa de teto e cabina | CAN, zona de porta, operador, barreira, ventilador, carga, segurança, inspeção, interfone | /24 a /40 | 39-45 (CTB) |
| 12 | Chamadas e display | CCB, HCB | /45 | 50-55, 88-90 |
| 13 | Poço e caixa de corrida | Segurança do poço, portas, desaceleração, limites, iluminação, grupo, cabos | /41 a /44, /46 a /49 | 55-59 |
| 14 | Conferência antes de energizar | Listas de verificação | — | 21, 59-61 |
| 15 | Comissionamento e falhas | Teclado, painel, aplicativo, parâmetros, autoajustes, falhas na partida | /5, /6 | 62-97 |

Referência de abertura: diagrama geral do fabricante (guia, página 98), rotulado como montagem padrão.
Recebimento, ambiente e montagem mecânica: guia 12-19. Segurança: guia 6-11. Capa, índice, listas de peças:
diagrama /1 a /4 e guia 1-5. A página 99 do guia é a contracapa.

### Alcance da leitura (2026-11-30)
- Guia: texto das 99 páginas lido. Figuras vistas: 20, 23, 25, 26, 33, 56, 60, 73 e 98. As demais figuras não.
- Diagrama: títulos das 51 páginas. Folhas vistas em imagem: /9, /13, /21 e /23. O encaixe das outras folhas nos
  níveis é pelo título e precisa ser confirmado ao chegar em cada nível.

### Diferenças a respeitar nas telas
| # | Assunto | Guia | Diagrama ou montagem | Tratamento |
|---|---|---|---|---|
| 1 | Onde encaixa o cartão PG | J12 (págs. 37 e 46); J2 é da placa de potência (pág. 36) | A figura da /9 mostra J12, mas a Nota 1 da mesma folha manda ligar no J2 | Tela mostra J12; Gelson confirma no quadro |
| 2 | Bornes do cartão PG-E | Tabela 4-17 (pág. 48) | /9: mesmos pinos para A, B, Z, C, D, COM e VCC | Conferem |
| 3 | Entrada da rede | Mostra um contator de segurança antes de R/S/T (pág. 25) | /9: sem contator na entrada; TA antes do inversor | Vale o diagrama |
| 4 | Bitola de força, 7,5 kW | 4 mm², 2,5 N·m, terminal GTNR4-5 (pág. 26) | Lista de fios: 6 mm² | Conferir terminal e torque com o responsável |
| 5 | X4 e X5 | O guia se contradiz: padrão X4 = bypass e X5 sem função (pág. 74), mas E41 cita X4 na segurança e E42 cita X5 nas fechaduras (pág. 92) | /21: X4 bypass; X5 realimentação do freio 2 | Vale /21 com os parâmetros da /5, a conferir |
| 6 | Caixa de teto | MCTC-CTB | /25 a /39: caixas D1/D2/D3-G; o livro descreve CTW-B3 | Não usar bornes do CTB como montagem VP; confirmar o modelo |
| 7 | Parâmetros de motor | Valores de exemplo (pág. 78, ex.: 5,0 kW) | Valem a plaqueta do motor e o projeto | Nunca apresentar como valor do quadro |

## Primeira entrega
Para seguir a hierarquia (aprovado em 2026-11-30), em vez da ERB-A1, começa pelos
níveis 1 a 3, a força: entrada RST, inversor e saída UVW, incluindo QF, TA, SW, FX, resistor de frenagem, terra e o
início dos ramais de comando.
Entrega: o motor completo (cadastro, aprovação, tela do técnico, tela de confirmação do administrador, busca por
borne, hierarquia de navegação e as três vistas), com a carga dos níveis 1 a 3 como `a_conferir`.

Passos seguintes, um nível por vez, na ordem da tabela. A ERB-A1 e os SZS entram no nível 10; o levantamento e a
confirmação do ERB ZQ2- → BY 6 já estão registrados neste documento.
A pendência de segurança do ERB ZQ+ → SW 73 **não espera** o nível 10: vale para o quadro, não para a tela.

**Texto do administrador ou lista simples bastam para editar.** Não há editor gráfico.

## Carga inicial e pendências
Níveis 1 a 3: folhas /8 e /9 e a `Lista de fios.xlsx` (fios 22, 80 a 87, 97 a 102, 115 a 119 e os de terra,
que o desenho mostra só como símbolo).
A tabela e a origem abaixo são do levantamento do resgate (nível 10).
Origem: `Lista de fios.xlsx`, folhas /13 e /23 do diagrama oficial, planilha `INSPEÇÃO DENTRO DO QUADRO_v2.xlsx`,
manual do ERB 19010850-B01.

| Pendência | Situação na carga |
|---|---|
| SZS2-4: lista diz ERB ZQ+, planilha diz ZQ2- | `em_conflito` |
| ERB ZQ+ → SW 73 sem bloco SZS; pela /13, a saída da ERB ficaria ligada ao freio 2 em operação | `a_conferir`, **segurança**: precisa do responsável técnico antes de ser confirmada |
| L e N da ERB: lista invertida em relação ao desenho | `em_conflito` |
| BPQ+ e BPQ-: sem destino nas fontes consultadas | sem ligação |
| SZS1 a SZS5 no mesmo atuador? Retém ou volta sozinho? | o estado "Resgate" não é confirmado até a resposta |
| Plugue MT permanece na KCB no resgate? | `a_conferir` |

## O guia EN-B00
99 páginas. Serve ao controlador (bornes, PG, CTB, chamadas, comissionamento). A busca no texto não achou ERB, ZQ
nem KCB. O diagrama geral dele (pág. PDF 98) é a montagem padrão do fabricante, com caixa de teto CTB; o livro
descreve a CTW-B3. Não entra como fonte da montagem VerticalParts.

## Restrições
- Site atual: React, Vite, Tailwind e Supabase; perfis `cliente`, `tecnico`, `producao`, `admin` já existem.
- Push na `main` publica o site sozinho, sem esperar o CI.
- Migração no banco real só com confirmação do Gelson.
- Publicar páginas de documentos do fabricante: confirmar antes a permissão de uso. Sem ela, a vista mostra só
  nome do documento e página.
- Uso no celular. Interface em português; documentos originais em inglês.

## Critério de pronto da primeira entrega
- A navegação mostra os 15 níveis na ordem; os ainda não feitos aparecem como "em preparação".
- Com carga de teste confirmada, de "XA R" chega-se ao R do inversor, e de "U" ao motor, com o ramo do FX.
- Conta de técnico não recebe, na resposta do banco, nenhum dado não confirmado (teste automático).
- Um borne com jumper ou dois fios mostra todos os ramos nos dois estados (teste).
- Alterar uma ligação confirmada a tira do ar (teste).
- Funciona em largura de celular.

## Fica a cargo de quem construir
Nomes das tabelas, disposição dos desenhos por tipo, onde roda a busca de caminhos (respeitando a regra de
visibilidade no banco) e formato do arquivo de carga.
