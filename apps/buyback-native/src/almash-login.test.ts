import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { customerSignInNotice } from '@almash/kit/customer-login';
import { ALMASH_WORDS, almashLogin, almashWords, type Ended, type Phone } from './almash-login.ts';

const SITE = 'https://buybackprogram.ca', CODE = 'c'.repeat(43), BACK = `${SITE}/app/account-callback`;
function phone(over: Partial<Phone> = {}) {
  const s = { kept: null as string | null, opened: [] as string[], sent: [] as string[][], token: '', t: 1_000_000, heard: [] as Ended[] };
  const login = almashLogin({ site: SITE, now: () => s.t, random: () => new Uint8Array(32).fill(7), digest: async (t) => createHash('sha256').update(t).digest('base64'),
    read: async () => s.kept, write: async (v) => { s.kept = v; }, browse: async (u) => { s.opened.push(u); },
    exchange: async (c, v) => { s.sent.push([c, v]); return { ok: true, data: { token: 'session' } }; }, signedIn: async (t) => { s.token = t; }, ...over });
  return { s, login };
}
test('the words are the website\'s, and an unknown reason still says to try again', () => {
  for (const [k, v] of Object.entries(ALMASH_WORDS)) assert.equal(customerSignInNotice(k), v, k);
  assert.equal(almashWords('toString'), ALMASH_WORDS.expired);
});
test('the browser opens with the challenge only; the code and the verifier sign the person in once', async () => {
  const { s, login } = phone(); login.on((r) => s.heard.push(r));
  await login.start();
  const verifier = (JSON.parse(s.kept!) as { verifier: string }).verifier, challenge = createHash('sha256').update(verifier).digest('base64url');
  assert.deepEqual(s.opened, [`${SITE}/account/almash/start?app=1&challenge=${challenge}`]); assert.ok(!s.opened[0]!.includes(verifier));
  await login.finish(`${BACK}?code=${CODE}`);
  assert.deepEqual(s.sent, [[CODE, verifier]]); assert.equal(s.token, 'session'); assert.equal(s.kept, null); assert.deepEqual(s.heard, [{ ok: true }]);
  await login.finish(`${BACK}?code=${CODE}`);
  assert.equal(s.sent.length, 1, 'the same link a second time asks the server nothing'); assert.deepEqual(s.heard.at(-1), { ok: false, message: ALMASH_WORDS.expired });
});
test('a late return, a refusal and a return nobody started sign nobody in', async () => {
  const { s, login } = phone(); login.on((r) => s.heard.push(r));
  await login.start(); s.t += 11 * 60_000; await login.finish(`${BACK}?code=${CODE}`);
  await login.start(); await login.finish(`${BACK}?error=cancelled`); assert.equal(s.kept, null);
  await login.finish(`${BACK}?code=${CODE}`);
  assert.deepEqual(s.heard.map((x) => (x.ok ? 'ok' : x.message)), [ALMASH_WORDS.expired, ALMASH_WORDS.cancelled, ALMASH_WORDS.expired]);
  assert.equal(s.sent.length, 0); assert.equal(s.token, '');
});
test('another address is left alone', async () => {
  const { s, login } = phone(); await login.start(); const kept = s.kept;
  for (const u of [`https://buybackprogram.ca.evil.test/app/account-callback?code=${CODE}`, `${SITE}/sale/abc`, BACK]) await login.finish(u);
  assert.equal(s.kept, kept); assert.equal(s.sent.length, 0);
});
test('a refusal of the server reaches the screen also when it opens a moment later', async () => {
  const { s, login } = phone({ exchange: async () => ({ ok: false, error: ALMASH_WORDS.no_account! }) });
  await login.start(); await login.finish(`${BACK}?code=${CODE}`);
  login.on((r) => s.heard.push(r)); login.on((r) => s.heard.push(r));
  assert.deepEqual(s.heard, [{ ok: false, message: ALMASH_WORDS.no_account }], 'told once'); assert.equal(s.token, '');
});
