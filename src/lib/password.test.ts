import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword, hashPassword, passwordProblem } from './password.ts';

test('a password is kept as a salted scrypt hash and checks only against itself', async () => {
  const a = await hashPassword('correct horse battery'), b = await hashPassword('correct horse battery');
  assert.match(a, /^scrypt\$[\w-]{22}\$[\w-]{86}$/);
  assert.notEqual(a, b, 'each hash has its own salt');
  assert.equal(await checkPassword('correct horse battery', a), true);
  assert.equal(await checkPassword('correct horse batterx', a), false);
  assert.equal(await checkPassword('anything', null), false);
  assert.equal(await checkPassword('anything', 'plain$text'), false);
});
test('weak passwords are refused in plain words', () => {
  assert.equal(passwordProblem('short'), 'Use at least 10 characters.');
  assert.match(passwordProblem('aaaaaaaaaaaa') ?? '', /harder to guess/);
  assert.match(passwordProblem('password12345') ?? '', /harder to guess/);
  assert.equal(passwordProblem('a long enough phrase'), null);
});

test('a password longer than the cap is refused before any hashing', async () => {
  const { MAX_PASSWORD } = await import('./password.ts');
  const stored = await hashPassword('correct horse battery');
  const t = performance.now();
  assert.equal(await checkPassword('x'.repeat(2_000_000), stored), false);
  assert.ok(performance.now() - t < 50, 'no slow hash ran');
  assert.equal(await checkPassword('correct horse battery', stored), true);
  assert.equal(MAX_PASSWORD, 200);
});
