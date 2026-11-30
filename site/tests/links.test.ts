// Links de e-mail e mensagens das telas de acesso. Rodar com: node --test tests/*.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerLink, mensagemDeErro } from '../src/auth/links.ts';

test('lê o link de confirmação e o de nova senha', () => {
  assert.deepEqual(lerLink('#token_hash=abc123&type=email'), { tokenHash: 'abc123', tipo: 'email' });
  assert.deepEqual(lerLink('#token_hash=xyz&type=recovery'), { tokenHash: 'xyz', tipo: 'recovery' });
});

for (const ruim of ['', '#type=email', '#token_hash=abc', '#token_hash=abc&type=invite', '#access_token=abc&type=recovery']) {
  test(`recusa link incompleto ou de outro tipo: "${ruim}"`, () => assert.equal(lerLink(ruim), null));
}

test('traduz os erros comuns sem mostrar texto do servidor', () => {
  assert.equal(
    mensagemDeErro('New password should be different from the old password.'),
    'A nova senha precisa ser diferente da atual.',
  );
  assert.equal(mensagemDeErro('Password should be at least 10 characters'), 'Senha fraca. Use pelo menos 10 caracteres e evite senhas comuns.');
  assert.equal(mensagemDeErro('database exploded: table x'), 'Não foi possível concluir. Tente novamente.');
});
