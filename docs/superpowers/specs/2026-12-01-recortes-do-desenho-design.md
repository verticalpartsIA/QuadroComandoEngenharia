# Recortes do desenho com pinos clicáveis

- **Data:** 2026-12-01
- **Solicitante e aprovador:** Gelson Simões
- **Estado:** aprovado pelo Gelson em 2026-12-01 e implementado neste branch. **Ainda não aplicado ao banco real nem
  publicado.**
- Complementa `2026-11-30-telas-producao-quadro-design.md`. Onde divergir, vale este.

## O que se quer, e por quê
O Gelson prefere, no lugar de fotos das placas, **um recorte do próprio desenho** (exemplo dele: a folha /48). O
técnico toca num pino do recorte e vai para a resposta daquele borne.

Motivo, no meu entendimento (não foi dito por ele): o desenho tem os nomes e números legíveis e não depende de
foto boa. Uma imagem com vários conectores mantém a visão do conjunto.

## Objetivos
- Um recorte serve a **vários componentes** ao mesmo tempo.
- Tocar num ponto abre a tela do borne, a mesma de hoje.
- Corrigir depois de publicado é rápido: tirar do ar, ajustar, publicar de novo.

## Fora desta etapa
- Achar os pontos automaticamente pelo texto do PDF (marcação é manual).
- Editar o desenho dentro do site. Recorte errado é refeito fora e enviado de novo.
- Mudar a foto de peça que já existe (um componente, uma foto). Ela continua funcionando.

## Fracasso, mesmo funcionando
- O técnico seguir uma linha do desenho que não é a montagem da VerticalParts.
- Um ponto sobre o pino errado.
- Aparecer como liberado algo que não foi confirmado.

## Abordagens
| Abordagem | Ganha | Perde |
|---|---|---|
| **A. Um recorte com vários componentes (escolhida)** | Uma imagem para o conjunto; mantém o contexto | Muda o banco e as telas |
| B. Um recorte por componente, na tela atual | Sem mudar o código | Muitas imagens; perde o conjunto |
| C. Foto da placa | Mostra a peça real | O Gelson prefere o desenho |

O Gelson escolheu A em 2026-12-01 e disse que, se depois de publicado vir algo a corrigir, corrige-se.

## Como funciona

### O recorte
Tem título, nível, número da folha, imagem e situação (publicado ou não). Tem a lista dos componentes que aparecem
nele e um ponto por borne. Um borne pode ter ponto em mais de um recorte, e no máximo um em cada.

### Administrador
1. Em um nível, cria o recorte: título, folha, componentes e imagem (JPG, PNG ou WebP, até 10 MB).
2. Escolhe um borne na lista (agrupada por componente) e toca no lugar dele na imagem. Há "Ampliar".
3. **Publica** somente com a imagem desenhada na tela e com ponto em **todos os bornes cadastrados** dos
   componentes escolhidos. A confirmação diz que os pontos foram conferidos. A exigência dos pontos vale **no
   banco**, não só na tela (proposta minha; na foto de peça ela é só da tela). Apagar recorte fica fora desta
   etapa: tirar do ar basta.
4. **Tirar do ar:** um toque, a qualquer momento, sem apagar pontos.
5. Mexer num ponto, mudar a lista de componentes ou trocar a imagem tira do ar. Trocar a imagem apaga os pontos.

### Técnico e produção
- No nível, vê os recortes publicados e toca num ponto.
- Na tela do borne, vê os recortes publicados que contêm o borne, com ele destacado. Destinos só são destacados
  quando a ligação está confirmada, como na resposta de hoje.
- Como foi construído: na tela do borne os recortes ficam na aba "Desenho do fabricante" e somem quando o borne não
  tem liberação.
- Borne com ligação não liberada mantém o aviso de caminho incompleto, também no ponto.

### Aviso fixo
Junto de **todo** recorte, para todos os perfis:

> **Desenho do fabricante. Para ligar, vale a resposta confirmada.**

**Risco aceito pelo Gelson:** o banco esconde o destino não confirmado na resposta, mas **as linhas impressas na
imagem continuam visíveis**. O controle é a publicação de cada recorte pelo administrador, o aviso e o "Tirar do
ar". Folhas de layout (/21, /37) têm pinos sem ligações e quase não têm esse risco; folhas de ligação (como a /48)
têm.

### Quem vê
A mesma regra das fotos de peça, no banco (RLS): não publicado, só o administrador. Publicado, quem pode ver o
quadro. Cliente e conta não aprovada, nada. A imagem fica em armazenamento privado.

## Restrições
- O repositório é público: nenhum recorte, sinal ou ligação real em código, teste, migração ou documento. Testes
  usam dados inventados (componentes `AA`, `BB`).
- Imagem só em armazenamento privado. A regra de imagens do site (`img-src`) já permite o Supabase do projeto.
- Sem dependência nova no site.
- Migração no banco real, push, PR e merge só com o pedido do Gelson.
- Uso no celular: a rolagem do recorte ampliado fica dentro da moldura.

## Primeira entrega
1. O mecanismo acima, com a foto de peça atual intacta.
2. O botão "Tirar do ar" também na foto de peça (proposta minha: serve à mesma necessidade de corrigir depois).
3. O primeiro recorte, **caixa de inspeção do poço (folha /48)**, nível 13 (proposta minha: foi o exemplo do
   Gelson). Eu gero a imagem direto do PDF, fora do repositório; o Gelson envia, confere os pontos e publica.
4. A carga dos conectores desse recorte, com todos os pinos (inclusive os vazios), o sinal como rótulo, e **somente
   as ligações que o desenho traça**, cada uma `a_conferir` e conferida por mim na folha ampliada. A mesma sigla de
   plugue aparece nas duas caixas da folha: os códigos precisam diferenciar a caixa.

Ficar fora do primeiro recorte: a caixa de chaves do poço, da mesma folha (proposta minha, para o primeiro ser
pequeno).

Depois, um por vez: KCB (/21), caixa de teto **D3-G** (/37; a montada, segundo o Gelson) e os demais.

## Critério de pronto
- Teste: conta de técnico não recebe recorte não publicado, nem seus pontos, nem a imagem.
- Teste: publicar exige todos os bornes dos componentes escolhidos; trocar imagem, mover ponto ou mudar
  componentes tira do ar.
- No navegador, com a regra de segurança do `.htaccess`: tocar num ponto abre o borne certo; imagem que falha
  não mostra pontos e não deixa publicar; o aviso fixo aparece; funciona em largura de celular.
- A foto de peça continua passando nos testes atuais.

## Em aberto
- **Permissão de uso dos desenhos (respondida).** O documento de 2026-11-30 exige confirmar, antes de publicar páginas
  do fabricante, a permissão de uso; sem ela, o site mostra só documento e página. Em 2026-12-01 o Gelson escreveu:
  "Confirmo mostrar desenho inovance".

## Fica a cargo de quem construir
Nomes e formato das tabelas, como reaproveitar a tela de foto e a de marcação, onde fica o botão de criar recorte e
o formato da carga.
