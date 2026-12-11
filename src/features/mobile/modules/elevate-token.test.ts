import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ELEVATE_SECONDS, checkElevation, signElevation } from './elevate-token.ts';

const SECRET = 'a'.repeat(40), NOW = 1_800_000_000_000;
const t = () => signElevation('key-1', 'staff-1', SECRET, NOW)!;

test('a fresh token for the same key and person is accepted', () => assert.equal(checkElevation(t(), 'key-1', 'staff-1', SECRET, NOW + 1000), true));
test('it expires after five minutes', () => {
  assert.equal(checkElevation(t(), 'key-1', 'staff-1', SECRET, NOW + (ELEVATE_SECONDS - 1) * 1000), true);
  assert.equal(checkElevation(t(), 'key-1', 'staff-1', SECRET, NOW + ELEVATE_SECONDS * 1000), false);
});
test('another phone key or another person is refused', () => {
  assert.equal(checkElevation(t(), 'key-2', 'staff-1', SECRET, NOW), false);
  assert.equal(checkElevation(t(), 'key-1', 'staff-2', SECRET, NOW), false);
});
test('a changed body, a changed signature or a wrong secret is refused', () => {
  const [b, m] = t().split('.');
  const forged = Buffer.from(JSON.stringify({ k: 'key-1', s: 'staff-1', a: 'money', e: 9_999_999_999 })).toString('base64url');
  assert.equal(checkElevation(`${forged}.${m}`, 'key-1', 'staff-1', SECRET, NOW), false);
  assert.equal(checkElevation(`${b}.${m!.slice(0, -2)}AA`, 'key-1', 'staff-1', SECRET, NOW), false);
  assert.equal(checkElevation(t(), 'key-1', 'staff-1', 'b'.repeat(40), NOW), false);
  assert.equal(checkElevation(`${b}.${m}.x`, 'key-1', 'staff-1', SECRET, NOW), false);
});
test('missing, empty or garbage tokens are refused', () => {
  for (const x of [null, '', 'x', '.', 'a.b', 'e30.e30']) assert.equal(checkElevation(x, 'key-1', 'staff-1', SECRET, NOW), false, String(x));
});
test('with no secret, or a short one, nothing is made and nothing passes', () => {
  assert.equal(signElevation('key-1', 'staff-1', '', NOW), null);
  assert.equal(signElevation('key-1', 'staff-1', 'short', NOW), null);
  assert.equal(checkElevation(t(), 'key-1', 'staff-1', '', NOW), false);
});
