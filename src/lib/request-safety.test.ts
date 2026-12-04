import test from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, emailForm, refusalText, safeKey, sameSecret } from './request-safety.ts';

const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
test('in production only the proxy header counts: a typed forwarded-for is ignored', () => {
  assert.equal(clientIp(h({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '1.2.3.4' }), true), '203.0.113.9');
  assert.equal(clientIp(h({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8' }), true), null);
  assert.equal(clientIp(h({}), true), null);
});
test('on a developer machine the forwarded headers are read', () => {
  assert.equal(clientIp(h({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), false), '1.2.3.4');
  assert.equal(clientIp(h({ 'x-real-ip': '5.6.7.8' }), false), '5.6.7.8');
});
test('keys that reach an object prototype are refused', () => {
  assert.equal(safeKey('__proto__'), false); assert.equal(safeKey('constructor'), false); assert.equal(safeKey('prototype'), false); assert.equal(safeKey('note'), true);
});
test('a look-alike spelling of an address is the same address', () => {
  assert.equal(emailForm('Ｖictim@Example.TEST '), 'victim@example.test');
  assert.equal(emailForm('not an address'), '');
  assert.equal(emailForm(`${'a'.repeat(250)}@example.test`), '');
  assert.equal(emailForm(42), '');
});
test('secrets are compared whole', () => {
  assert.equal(sameSecret('abc', 'abc'), true); assert.equal(sameSecret('abc', 'abd'), false); assert.equal(sameSecret('abc', 'abcd'), false); assert.equal(sameSecret('', ''), true);
});

test('masking personal data stays quick on the longest text the error log reads', async () => {
  const { maskPersonal } = await import('../../packages/kit/src/db/friendly.ts');
  const t = performance.now();
  maskPersonal('a@'.repeat(1000)); maskPersonal('1 '.repeat(3000)); maskPersonal(`${'a'.repeat(1990)}@${'b'.repeat(8)}`);
  assert.ok(performance.now() - t < 500, `took ${Math.round(performance.now() - t)} ms`);
});
test('a refused sign-in reason is kept without an address or a long token (REQ-165)', () => {
  assert.equal(refusalText('invalid_grant  for kim@example.test code 4/0AbCdEfGhIjKlMnOpQrStUvWxYz012345'), 'invalid_grant for [email] code 4/[token]');
  assert.equal(refusalText('x'.repeat(10).concat(' ').repeat(100)).length, 400);
});
