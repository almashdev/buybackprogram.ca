import test from 'node:test';
import assert from 'node:assert/strict';
import { createElevation, ELEVATE_HEADER, type PostApi } from './elevate.ts';

const calls: Array<{ path: string; body: unknown; headers?: Record<string, string> }> = [];
const fake = (replies: unknown[]): PostApi => ({ post: (async (_a: string, path: string, body: unknown, headers?: Record<string, string>) => { calls.push({ path, body, headers }); return replies.shift(); }) as PostApi['post'] });

test('a code is checked for shape first and a token is kept for five minutes less a moment', async () => {
  calls.length = 0; let t = 1_000_000; const e = createElevation(() => t);
  assert.equal((await e.exchange(fake([]), '12 34')).ok, false); assert.equal(calls.length, 0);
  assert.equal((await e.exchange(fake([{ ok: true, data: { token: 'tok', expires_in: 300 } }]), '123 456')).ok, true);
  assert.deepEqual(calls[0], { path: '/staff/elevate', body: { code: '123456' }, headers: undefined });
  t += 284_000; assert.equal(e.token(), 'tok');
  t += 2_000; assert.equal(e.token(), null);
});
test('a refused code keeps no token', async () => {
  const e = createElevation();
  const r = await e.exchange(fake([{ ok: false, code: 'refused', error: 'That code did not match. Check the 6-digit code.' }]), '123456');
  assert.equal(r.ok, false); assert.equal(e.live(), false);
});
test('a money request sends the token header; with no token it asks for one and sends nothing', async () => {
  calls.length = 0; const e = createElevation();
  assert.deepEqual(await e.send(fake([]), '/staff/ops/money/do', {}), { need: true }); assert.equal(calls.length, 0);
  await e.exchange(fake([{ ok: true, data: { token: 'tok', expires_in: 300 } }]), '123456');
  const r = await e.send(fake([{ ok: true, data: { done: true } }]), '/staff/ops/money/do', { name: 'payout_send' });
  assert.deepEqual(r, { need: false, answer: { ok: true, data: { done: true } } });
  assert.deepEqual(calls.at(-1)!.headers, { [ELEVATE_HEADER]: 'tok' });
});
test('a token the server no longer accepts is dropped and the person is asked again', async () => {
  const e = createElevation();
  await e.exchange(fake([{ ok: true, data: { token: 'tok', expires_in: 300 } }]), '123456');
  assert.deepEqual(await e.send(fake([{ ok: false, code: 'auth', error: 'Confirm with Face ID first.' }]), '/admin/money/do', {}), { need: true });
  assert.equal(e.live(), false);
});
test('a refusal from the database (second approver, limit) is shown, not retried', async () => {
  const e = createElevation();
  await e.exchange(fake([{ ok: true, data: { token: 'tok', expires_in: 300 } }]), '123456');
  const r = await e.send(fake([{ ok: false, code: 'refused', error: 'An Admin must approve this payout first.' }]), '/staff/ops/money/do', {});
  assert.equal(r.need, false); assert.equal(e.live(), true);
});
