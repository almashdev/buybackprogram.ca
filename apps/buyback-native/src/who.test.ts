import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeWho, shouldLock } from './who.ts';
import { timedFetch } from './api.ts';

const offline = { ok: false, code: 'offline', error: '' } as const, auth = { ok: false, code: 'auth', error: '' } as const;
const last = JSON.stringify({ roles: ['seller', 'intake'], sellerName: 'Avery', staffName: 'Ira' });
test('no signal keeps the last roles; a refused key drops them', () => {
  assert.deepEqual(mergeWho(offline, offline, false, last), { roles: ['seller', 'intake'], sellerName: 'Avery', staffName: 'Ira' });
  assert.deepEqual(mergeWho({ ok: true, data: { name: 'Avery' } }, auth, false, last).roles, ['seller']);
  assert.deepEqual(mergeWho(null, null, false, last).roles, []);
  assert.deepEqual(mergeWho(null, offline, false, 'broken').roles, []);
});
test('the app locks after a minute away, never because of the Face ID sheet', () => {
  assert.equal(shouldLock(null, 1e9), false); assert.equal(shouldLock(1000, 30_000), false); assert.equal(shouldLock(1000, 61_000), true);
});
test('a stalled request is given up', async () => {
  const f = timedFetch(20, (_u, i) => new Promise((_r, no) => { i.signal!.addEventListener('abort', () => no(new Error('stopped'))); }));
  await assert.rejects((f as (u: string, i: unknown) => Promise<unknown>)('x', {}));
});
