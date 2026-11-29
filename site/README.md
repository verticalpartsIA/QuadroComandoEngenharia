# automacao.vpsistema.com

Vite + React + TypeScript, com Supabase (`vpquadrocomando`), publicado na Hostinger em `https://automacao.vpsistema.com`.
Esta versão tem entrada, pedido de acesso, login, recuperação de senha e aprovação de pessoas.
**Não tem o assistente nem conteúdo do livro.**

```text
npm install
npm test        # regras de acesso (banco em memória) e navegação
npm run dev     # exige .env.local (ver .env.example)
npm run build   # saída em dist/
```

Regra: nunca colocar conteúdo técnico no código do site. Tudo que entra no build pode ser baixado sem login.

## Publicação, nesta ordem

### 1. Banco (Supabase)
- [ ] Aplicar as duas migrações de `supabase/migrations/`, na ordem dos nomes.
- [ ] Rodar o advisor de segurança de novo.

### 2. Login (painel do Supabase > Authentication)
- [ ] **URL Configuration:** `Site URL` = endereço final; em Redirect URLs, `<endereço>/entrar` e `<endereço>/nova-senha`.
- [ ] **SMTP próprio** (quem digita a senha do SMTP é você, direto no painel). Sem isso, e-mails de confirmação
      não chegam a pessoas de fora da equipe do projeto.
- [ ] Tamanho mínimo de senha: 10. Ligar a proteção contra senha vazada.
- [ ] CAPTCHA Turnstile: a chave secreta vai no painel do Supabase; a chave pública em `VITE_TURNSTILE_SITE_KEY`.
      Ligar os dois lados juntos, senão o login para.
- [ ] Manter a confirmação de e-mail ligada.

### 3. GitHub
Repositório `verticalpartsIA/QuadroComandoEngenharia`, pasta `site/`. Os testes e o build rodam sozinhos
(`.github/workflows/site.yml`). Levar para a branch `producao` só o que passar.

### 4. Hostinger (plano Cloud): "App web em Node.js"
| Campo | Valor |
|---|---|
| Domínio | `automacao.vpsistema.com` |
| Repositório / branch | `QuadroComandoEngenharia` / `producao` |
| Diretório raiz | `site` |
| Tipo | Vite |
| Node | 24.x |
| Gerenciador | npm |
| Build | `build` |
| Saída | `dist` |
| Arquivo de entrada | nenhum |

Variáveis: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (chave publicável). Nunca `service_role` ou chave
secreta. Ativar SSL.

### 5. Conferir no endereço publicado
- [ ] `http://` redireciona para `https://`, sem laço de redirecionamento.
- [ ] Abrir `/entrar` direto e atualizar a página não dá 404.
- [ ] Os cabeçalhos do `.htaccess` aparecem na resposta e o console não mostra bloqueio de CSP.
- [ ] Pedido de acesso com um e-mail externo: a confirmação chega e a conta fica pendente.

### 6. Primeiro administrador
Faça seu cadastro pelo site, confirme o e-mail e então rode no banco, trocando o e-mail:

```sql
update public.profiles set status = 'aprovado', role = 'admin' where email = 'SEU_EMAIL';
```

## Antes de divulgar para pessoas de fora
- [ ] Revisar o aviso de privacidade (hoje é preliminar e sem canal de contato).
- [ ] Definir quem aprova os pedidos. Não há aviso automático de pedido novo: o administrador consulta a tela.
- [ ] Definir o prazo de guarda e como excluir cadastros.

## Testado e não testado
- Testado: regras de acesso das migrações em Postgres em memória (PGlite, com `auth` simulado); navegação;
  build; fluxos de login, espera e aprovação contra um servidor **falso**, em tela de celular.
- Não testado no ambiente real: cadastro, envio de e-mail, recuperação de senha, CAPTCHA e Hostinger.


## Modelos de e-mail (Supabase > Authentication > Emails)
Os textos ficam em `supabase/templates/` e são colados no painel. O link leva à página `/confirmar` do site, e o
código só é usado quando a pessoa clica em Continuar. Publicar o site **antes** de trocar os modelos.

| Modelo no painel | Assunto | Arquivo |
|---|---|---|
| Confirm signup | Confirme seu e-mail - automacao.vpsistema.com | `confirmar-cadastro.html` |
| Reset password | Criar nova senha - automacao.vpsistema.com | `nova-senha.html` |
