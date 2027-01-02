import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newSession, type CheckReply } from '@almash/kit/sso';
import { stepUpHref, stepUpOf } from './step-up.ts';

const T = 1_800_000_000;
const session = (sfa: number, checked = T) => ({ ...newSession({ sid: 's', sub: 'p', role: 'finance', functions: [], aal: 'aal2', sfa, mv: 1 }, checked) });
const never = async (): Promise<CheckReply | null> => { throw new Error('the hub was asked'); };

test('a second step within 15 minutes passes, an older one does not', async () => {
  assert.equal(await stepUpOf(session(T - 60), never, T), 'ok');
  assert.equal(await stepUpOf(session(T - 901), never, T), 'step_up');
});
test('a session due for its check asks the hub', async () => {
  const s = session(T - 400, T - 400);
  assert.equal(await stepUpOf(s, async () => ({ active: true, mv: 1 }), T), 'ok');
  assert.equal(await stepUpOf(s, async () => ({ active: false }), T), 'step_up');
  assert.equal(await stepUpOf(s, async () => null, T), 'hub_unavailable');
  assert.equal(await stepUpOf(s, never, T), 'hub_unavailable');
});
test('the link asks the hub for a fresh second step and comes back', () => assert.equal(stepUpHref('/staff/account'), '/sso/start?fresh=1&next=%2Fstaff%2Faccount'));

test('the local admin of the break-glass sign-in never passes: no keys, no codes, no money', async () => {
  const now = 1_800_000_000, s = newSession({ sid: 'x', sub: '00000000-0000-4000-8000-00000000b6b6', role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 0 }, now);
  assert.equal(await stepUpOf(s, async () => ({ active: true }), now), 'step_up');
});
