import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSession } from '@almash/kit/sso';
import { LOCAL_ADMIN_ID, localSession } from './local-admin.ts';

const T = 1_800_000_000;
const s = (sub: string) => newSession({ sid: 'x', sub, role: 'admin', functions: [], aal: 'aal2', sfa: T, mv: 0 }, T);

test('a break-glass session works for 30 minutes without the hub, and not one minute after the switch is off', () => {
  assert.equal(localSession(s(LOCAL_ADMIN_ID), true, T + 6 * 60), 'keep', 'the five minute question to the hub does not end it');
  assert.equal(localSession(s(LOCAL_ADMIN_ID), true, T + 31 * 60), 'end');
  assert.equal(localSession(s(LOCAL_ADMIN_ID), false, T + 60), 'end');
});
test('everyone else is asked about at the hub as before', () => {
  assert.equal(localSession(s('11111111-1111-4111-8111-111111111111'), true, T + 60), null);
});
test('the id is the one the database makes, and the gate asks here before the hub', () => {
  assert.ok(readFileSync('db/migrations/0012_internal_api.sql', 'utf8').includes(`v_id uuid := '${LOCAL_ADMIN_ID}'`));
  const gate = readFileSync('src/proxy.ts', 'utf8');
  assert.ok(gate.indexOf('localSession(s,') > 0 && gate.indexOf('localSession(s,') < gate.indexOf('const st = standing(s, false)'));
});

test('routes the proxy does not guard end a break-glass session too', () => {
  const t = readFileSync('src/server/staff.ts', 'utf8');
  assert.ok(/localSession\(s, env\.breakGlass\) === 'end'\) return null/.test(t));
});
