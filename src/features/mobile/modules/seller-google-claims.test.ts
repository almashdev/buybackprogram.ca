import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClaims } from './seller-google-claims.ts';

const NOW = 1_800_000_000_000, AUD = ['ios-client.apps.example', 'android-client.apps.example'];
const good = { iss: 'https://accounts.google.com', aud: 'ios-client.apps.example', exp: NOW / 1000 + 600, sub: '1234567890', email: 'Test.Person@Example.com', email_verified: true, name: 'Test Person' };

test('a good token gives the person, address in lower case', () => {
  const r = checkClaims(good, AUD, NOW);
  assert.deepEqual(r, { ok: true, who: { sub: '1234567890', email: 'test.person@example.com', email_verified: true, name: 'Test Person' } });
});
test('the bare issuer and a string "true" are accepted', () => {
  assert.equal(checkClaims({ ...good, iss: 'accounts.google.com', email_verified: 'true' }, AUD, NOW).ok, true);
});
test('wrong issuer is refused', () => { assert.deepEqual(checkClaims({ ...good, iss: 'https://evil.example' }, AUD, NOW), { ok: false, why: 'issuer' }); });
test('wrong audience is refused, and so is no configured audience', () => {
  assert.deepEqual(checkClaims({ ...good, aud: 'other.apps.example' }, AUD, NOW), { ok: false, why: 'audience' });
  assert.deepEqual(checkClaims(good, [], NOW), { ok: false, why: 'audience' });
});
test('an expired token is refused', () => { assert.deepEqual(checkClaims({ ...good, exp: NOW / 1000 - 1 }, AUD, NOW), { ok: false, why: 'expired' }); assert.equal(checkClaims({ ...good, exp: undefined }, AUD, NOW).ok, false); });
test('an unverified or missing address is refused', () => {
  assert.deepEqual(checkClaims({ ...good, email_verified: false }, AUD, NOW), { ok: false, why: 'unverified' });
  assert.deepEqual(checkClaims({ ...good, email_verified: undefined }, AUD, NOW), { ok: false, why: 'unverified' });
  assert.deepEqual(checkClaims({ ...good, email: '' }, AUD, NOW), { ok: false, why: 'email' });
});
test('a token without a subject is refused', () => { assert.deepEqual(checkClaims({ ...good, sub: '' }, AUD, NOW), { ok: false, why: 'subject' }); });
