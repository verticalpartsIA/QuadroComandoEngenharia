// Regras de entrada na plataforma. Rodar com: node --test tests/acesso.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { avaliarAcesso, entrar, lerAcesso, type ClienteAuth } from '../src/auth/acesso.ts';

const APROVADO = { status: 'aprovado', role: 'tecnico' };

/** Cliente falso do Supabase; registra se a sessão foi encerrada. */
function falso(o: {
  senhaOk?: boolean;
  sessao?: boolean;
  perfil?: { status: string; role: string | null } | null;
  erroPerfil?: boolean;
}) {
  const chamadas = { saiu: 0 };
  let sessao = o.sessao ? { user: { id: 'u1' } } : null;
  const cliente: ClienteAuth = {
    auth: {
      async signInWithPassword() {
        if (!o.senhaOk) return { data: { user: null }, error: { message: 'Invalid login credentials' } };
        sessao = { user: { id: 'u1' } };
        return { data: { user: { id: 'u1' } }, error: null };
      },
      async getSession() {
        return { data: { session: sessao }, error: null };
      },
      async signOut() {
        chamadas.saiu += 1;
        sessao = null;
        return { error: null };
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            o.erroPerfil ? { data: null, error: { message: 'falhou' } } : { data: o.perfil ?? null, error: null },
        }),
      }),
    }),
  };
  return { cliente, chamadas };
}

test('sem sessão fica de fora', () => assert.equal(avaliarAcesso(null, APROVADO).tipo, 'fora'));

for (const [nome, perfil] of [
  ['sem cadastro', null],
  ['pendente', { status: 'pendente', role: null }],
  ['suspenso', { status: 'suspenso', role: 'admin' }],
  ['recusado', { status: 'recusado', role: 'admin' }],
  ['aprovado sem perfil', { status: 'aprovado', role: null }],
] as const) {
  test(`conta ${nome} fica de fora`, () => assert.equal(avaliarAcesso('u1', perfil).tipo, 'fora'));
}

test('conta aprovada entra com o perfil do banco', () =>
  assert.deepEqual(avaliarAcesso('u1', APROVADO), { tipo: 'dentro', userId: 'u1', role: 'tecnico' }));

test('senha errada é recusada (antes virava administrador)', async () => {
  const { cliente } = falso({ senhaOk: false });
  await assert.rejects(entrar(cliente, 'a@exemplo.test', 'errada'), /E-mail ou senha incorretos/);
  assert.equal((await lerAcesso(cliente)).tipo, 'fora');
});

test('falha de conexão não libera acesso', async () => {
  const { cliente } = falso({ senhaOk: true });
  cliente.auth.signInWithPassword = async () => {
    throw new Error('Network Error');
  };
  await assert.rejects(entrar(cliente, 'a@exemplo.test', 'x'), /Não foi possível entrar/);
});

test('senha certa de conta não aprovada é recusada e a sessão é encerrada', async () => {
  const { cliente, chamadas } = falso({ senhaOk: true, perfil: { status: 'pendente', role: null } });
  await assert.rejects(entrar(cliente, 'a@exemplo.test', 'x'), /ainda não está liberado/);
  assert.equal(chamadas.saiu, 1);
});

test('se não der para ler o cadastro, não entra', async () => {
  const { cliente, chamadas } = falso({ senhaOk: true, erroPerfil: true });
  await assert.rejects(entrar(cliente, 'a@exemplo.test', 'x'), /Não foi possível entrar/);
  assert.equal(chamadas.saiu, 1);
  assert.equal((await lerAcesso(falso({ sessao: true, erroPerfil: true }).cliente)).tipo, 'fora');
});

test('conta aprovada entra', async () => {
  const { cliente } = falso({ senhaOk: true, perfil: APROVADO });
  assert.equal((await entrar(cliente, 'a@exemplo.test', 'x')).tipo, 'dentro');
  assert.equal((await lerAcesso(cliente)).tipo, 'dentro');
});

test('sem configuração, ninguém entra', async () => {
  assert.equal((await lerAcesso(null)).tipo, 'fora');
  await assert.rejects(entrar(null, 'a@exemplo.test', 'x'), /não está configurado/);
});

// Guarda contra a volta das três falhas encontradas no código.
const fontes = (readdirSync(new URL('../src', import.meta.url), { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => [f, readFileSync(new URL(`../src/${f.replaceAll('\\', '/')}`, import.meta.url), 'utf8')] as const);

test('não há token local de acesso automático no código', () =>
  assert.deepEqual(fontes.filter(([, s]) => /local-session-token|DEFAULT_TOKEN|DEFAULT_USER/.test(s)).map(([f]) => f), []));

test('a tela de login não vem preenchida nem com número de celular de exemplo', () => {
  const tela = readFileSync(new URL('../src/pages/LoginPage.tsx', import.meta.url), 'utf8');
  const iniciais = [...tela.matchAll(/set(?:Email|Password|PhoneNumber)\]\s*=\s*useState\(([^)]*)\)/g)].map((m) => m[1]);
  assert.deepEqual(iniciais, ["''", "''"]);
  assert.equal(/\d{10,}/.test(tela), false);
});
