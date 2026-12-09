# Bancada Digital · VerticalParts

A Bancada Digital acompanha a fabricação de quadros de comando em [automacao.vpsistema.com](https://automacao.vpsistema.com). Reúne ordens, procedimentos por modelo, checklists de execução, evidências e tratamento de desvios.

## Demonstração sem login

A Bancada abre o Kanban de demonstração para quem acessar sem sessão. Use `DEMO-001` para simular a furação, `DEMO-002` para consultar uma ordem em montagem e `DEMO-003` para simular a inspeção final com foto e um desvio em aberto. A demonstração permite cadastrar ordens e procedimentos, publicar revisões e acompanhar o fluxo até a liberação. Os exemplos e as alterações ficam no armazenamento do navegador e não são enviados ao Supabase. Use somente dados e fotos fictícios. A opção **Reiniciar demonstração** restaura os exemplos iniciais.

## Fluxo de trabalho

1. A Engenharia publica o procedimento aprovado de furação para um modelo e cadastra a ordem de produção. A ordem pode receber seu número de série durante a fabricação.
2. O operador abre a ordem no Kanban ou pelo QR Code da etiqueta. Com uma sessão autorizada, o link abre a ordem diretamente.
3. A ordem avança por furação, calhas e trilhos DIN, montagem, eletrificação e inspeção final. Cada etapa exige um procedimento publicado para o modelo. Ao iniciar, o sistema vincula a revisão à execução. A conclusão exige o checklist completo e a foto quando o procedimento a solicita.
4. O operador registra desvios na própria ordem. A Engenharia documenta o tratamento. A liberação para expedição exige todas as etapas concluídas e todos os desvios tratados.
5. O histórico mostra a revisão usada, quem iniciou e concluiu cada etapa, as evidências e a liberação.

Na lista de procedimentos, busque por título, modelo ou etapa. Abra a revisão para conferir o checklist e a exigência de foto. Desenhos e vídeos hospedados podem ser vinculados no texto do procedimento, um por linha, no formato `[Nome da referência](https://endereço)`. Use links permanentes de versões específicas e com as permissões da equipe, para que o histórico continue apontando para o material da revisão.

Comece com um modelo de caixa e o gabarito de 48 furos. Cadastre apenas desenhos, instruções e itens de conferência homologados pela Engenharia. O aplicativo vem vazio para a equipe inserir os procedimentos que de fato utiliza.

## Desenvolvimento

Use Node.js 24 e um projeto Supabase de testes.

```sh
cd site
npm ci
cp .env.example .env.local
npm run dev
npm test
npm run build
```

Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com a URL e a chave pública do ambiente. Para Supabase de testes, ajuste também a origem permitida no `Content-Security-Policy` de `site/public/.htaccess` se hospedar o build de homologação em Apache ou LiteSpeed. As variáveis Vite são incorporadas no build. Use uma chave pública e mantenha chaves de serviço no servidor.

Os testes executam o SQL em PostgreSQL local via PGlite. Exercitam permissões, revisão fixa, checklist, evidências, idempotência do registro de desvio pelo mesmo identificador e bloqueio da liberação.

## Banco e acessos

A instalação aplica uma vez `site/supabase/bancada.sql` no Supabase. Ela cria o esquema privado `vp_bancada` e a função pública autenticada `vp_bancada_request`. A função confere a associação ativa e o perfil antes de acessar as tabelas. Os registros da instalação anterior ficam no esquema legado para possibilitar retorno. A Bancada abre direto no domínio e usa uma sessão válida do Supabase Auth quando disponível. A entrada via SSO do portal `vpsistema.com` será integrada posteriormente. Enquanto a sessão estiver ausente, a interface oferece o ambiente de demonstração. Em links de ordens reais, preserva o endereço e informa que é necessária uma sessão autorizada. A futura integração deverá criar uma sessão válida para a Bancada e preservar o parâmetro `ordem` no retorno do portal.

A Engenharia publica, cadastra ordens, atualiza a série, trata desvios e libera expedição. Operadores consultam procedimentos, iniciam e concluem etapas e reportam desvios. Um administrador provisiona cada acesso no painel do banco. Use o UUID do usuário do Supabase Auth e o nome que deve aparecer no histórico.

```sql
insert into vp_bancada.members (id, name, role)
values ('UUID_DO_USUARIO', 'NOME NO HISTÓRICO', 'engenharia');
```

Use `operador` para os operadores. Para suspender um acesso, defina `active = false`. As fotos ficam no esquema privado e são carregadas sob demanda. O piloto mantém uma imagem por procedimento, execução ou desvio, com limite de aproximadamente 1 MB após a compressão.

## Publicação no mesmo endereço

1. Aplique o SQL no projeto `vpquadrocomando` e cadastre os acessos do piloto.
2. Gere o build com as variáveis do projeto de produção. Valide a entrada direta e, com uma sessão autorizada, teste uma ordem, o QR Code e uma foto em homologação.
3. Faça uma cópia da raiz atual do domínio na Hostinger. Publique os arquivos de `site/dist/` na mesma raiz, incluindo `.htaccess` e `sw.js`. Publique os arquivos versionados antes do novo `index.html`. O novo `sw.js` retira o service worker anterior quando o navegador o atualiza.
4. Confirme no domínio atual a entrada direta, o acesso pelo QR Code e o histórico da ordem com uma sessão autorizada. Guarde a cópia anterior para restauração. Em caso de retorno, restaure os arquivos anteriores na mesma raiz. O banco da versão anterior permanece disponível para esse procedimento.

O GitHub Actions testa e gera o build para validação. A publicação na Hostinger é uma etapa separada.

## Quadros de comando (checklist de montagem)

Área nova da Bancada para o pedido de quadro de comando: entrevista do pedido, checklist por bloco com baixa a cada item, observações da bancada, folha A4 final para assinar e calculadora de cabo de manobra. Abre pelo botão **Quadros** do menu ou direto em `/?area=quadros`. O visual segue o VP Design System (sem a tela de login dele).

**Como rodar:** `cd site && npm ci && npm run dev`; `npm test` roda os testes do domínio e `npm run build` confere tipos e gera o pacote.

**O que é demonstração hoje**
- O site usa só `site/catalogo/demo.json` (dados fictícios). Pedidos e observações ficam no `localStorage` do navegador (chave `vp-quadro-v1`) e não vão ao Supabase.
- O catálogo real do 7,5 kW / 220 V sem casa de máquinas é gerado por `npm run catalogo` a partir da lista de materiais e do esquema ZL 19061867. A Engenharia confere `site/catalogo/relatorio-pendencias.md` e preenche `site/catalogo/mapa-tag-codigo.json`; só depois o catálogo real entra no site (`catalogo-embutido.ts`).
- A folha final fica bloqueada enquanto houver peça sem código. Autotuning e procedimentos aparecem como PENDENTE até a Engenharia aprovar o texto (`textos.ts`).

**Ainda não entregue:** etiquetas Zebra (ZPL, impressão pelo Browser Print e tela de Etiquetas) aguardam o aprovado do mockup e o teste na impressora real; login com SSO e banco compartilhado; demais variantes; fiação externa.
