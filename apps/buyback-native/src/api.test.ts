import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi, isKey, saleCode, testToken, bySection, unanswered, type Item } from './api.ts';

const calls: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
const fake = (reply: unknown) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { calls.push({ url, init }); return { status: 200, json: async () => reply }; };

test('a seller call sends no key; a staff call sends the key and the build', async () => {
  calls.length = 0;
  const api = createApi('https://x/api/m/v1', 3, { get: async () => `bbk_${'a'.repeat(64)}` }, fake({ ok: true, data: {} }));
  await api.catalogue(); await api.board();
  assert.equal(calls[0]!.init.headers.authorization, undefined);
  assert.equal(calls[0]!.init.headers['x-buyback-build'], '3');
  assert.match(calls[1]!.init.headers.authorization!, /^Bearer bbk_a{64}$/);
});
test('a staff call without a key does not reach the network', async () => {
  calls.length = 0;
  const r = await createApi('https://x', 1, { get: async () => null }, fake({ ok: true, data: {} })).board();
  assert.equal(r.ok, false); assert.equal(calls.length, 0);
});
test('no connection and a non-JSON reply both come back as plain errors', async () => {
  const off = await createApi('https://x', 1, { get: async () => null }, async () => { throw new Error('net'); }).meta();
  assert.deepEqual(off.ok === false && off.code, 'offline');
  const bad = await createApi('https://x', 1, { get: async () => null }, async () => ({ status: 502, json: async () => { throw new Error('html'); } })).meta();
  assert.equal(bad.ok === false && bad.code, 'refused');
});
test('ids are encoded into the path', async () => {
  calls.length = 0;
  await createApi('https://x', 1, { get: async () => 'k' }, fake({ ok: true, data: {} })).sale('a/b');
  assert.equal(calls[0]!.url, 'https://x/staff/sales/a%2Fb');
});
test('keys, sale codes and test links are read strictly', () => {
  assert.equal(isKey(`bbk_${'0f'.repeat(32)}`), true); assert.equal(isKey('bbk_short'), false);
  assert.equal(saleCode('https://buybackprogram.ca/s/bb-7k3m9q'), 'BB-7K3M9Q'); assert.equal(saleCode('hello'), null);
  const t = 'a'.repeat(32);
  assert.equal(testToken(`https://buybackprogram.ca/test/${t}`), t);
  assert.equal(testToken(`https://evil.example/test/${t}`), null);
  assert.equal(testToken(`https://buybackprogram.ca.evil.example/test/${t}`), null);
});
test('items group by section and the unanswered ones are found', () => {
  const it = (key: string, section: string): Item => ({ key, section, label: key, help: null, widget: null, choices: null });
  const items = [it('a', 'Screen'), it('b', 'Audio'), it('c', 'Screen')];
  assert.deepEqual(bySection(items).map((g) => [g.section, g.items.length]), [['Screen', 2], ['Audio', 1]]);
  assert.deepEqual(unanswered(items, { a: {} }).map((i) => i.key), ['b', 'c']);
});
test('phone alerts register, remove and test through the staff key', async () => {
  calls.length = 0;
  const api = createApi('https://x', 1, { get: async () => 'k' }, fake({ ok: true, data: {} }));
  await api.pushRegister('t'.repeat(30), 'ios', 'iPhone');
  await api.pushRemove(null);
  await api.pushTest();
  assert.deepEqual(calls.map((c) => c.url), ['https://x/staff/push', 'https://x/staff/push/remove', 'https://x/staff/push/test']);
  assert.equal(calls[0]!.init.method, 'POST');
});
test('extra headers reach the request and the key stays', async () => {
  calls.length = 0;
  const api = createApi('https://x', 3, { get: async () => `bbk_${'a'.repeat(64)}` }, fake({ ok: true, data: {} }));
  await api.post('staff', '/staff/ops/money/do', { name: 'x' }, { 'x-buyback-elevate': 'tok' });
  assert.equal(calls[0]!.init.headers['x-buyback-elevate'], 'tok');
  assert.match(calls[0]!.init.headers.authorization!, /^Bearer bbk_/);
  assert.equal(calls[0]!.init.headers['x-buyback-build'], '3');
});
