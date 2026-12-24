import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_ACTIONS, bankVerifyAct, banksSwitch, commissionAdmin, moneyAdmin, payoutAdminActs, reviewAdmin } from './staff-ops-admin.ts';
import { ACTIONS, shapeAction } from './staff-ops-shape.ts';
import type { Act, Block } from './staff-ops-model.ts';

const ADMIN = { id: 'a1', role: 'admin' }, FIN = { id: 'f1', role: 'finance' };
const actsOf = (bs: Block[]): Act[] => bs.flatMap((b) => (b.t === 'form' ? [b.act] : []));
const ready = { id: 'p1', status: 'ready', needs_approval: true, prepared_by: 'f1', awx: null };

test('Admin actions show to an Admin only, as on the website', () => {
  assert.equal(moneyAdmin('draft', '2026-10-01', '2026-12-01', FIN).length, 0);
  assert.equal(moneyAdmin('final', '2026-10-01', '2026-12-01', ADMIN).length, 0);
  assert.equal(moneyAdmin('draft', '2026-12-01', '2026-12-01', ADMIN).length, 0);
  assert.deepEqual(actsOf(moneyAdmin('draft', '2026-10-01', '2026-12-01', ADMIN)).map((a) => a.name), ['statement_finalise']);
  assert.equal(commissionAdmin(false, '2026-11-01', FIN).length, 0);
  assert.deepEqual(actsOf(commissionAdmin(false, '2026-11-01', ADMIN)).map((a) => a.name), ['commission_lock', 'commission_tier_set']);
  assert.deepEqual(actsOf(commissionAdmin(true, '2026-11-01', ADMIN)).map((a) => a.name), ['commission_tier_set']);
  assert.equal(banksSwitch(true, FIN).length, 0);
  assert.equal(actsOf(banksSwitch(true, ADMIN))[0]!.values!.on, 'false');
  assert.equal(actsOf(banksSwitch(false, ADMIN))[0]!.values!.on, 'true');
  assert.equal(bankVerifyAct('b1', false, FIN).length, 0);
  assert.equal(bankVerifyAct('b1', true, ADMIN).length, 0);
  assert.equal(bankVerifyAct('b1', false, ADMIN)[0]!.name, 'payout_bank_verify');
  assert.equal(reviewAdmin(FIN).length, 0);
  assert.equal(actsOf(reviewAdmin(ADMIN))[0]!.name, 'outside_review_add');
});
test('approving needs an Admin who did not prepare the payout', () => {
  assert.deepEqual(payoutAdminActs(ready, ADMIN).map((a) => a.name), ['payout_approve']);
  assert.deepEqual(payoutAdminActs({ ...ready, prepared_by: 'a1' }, ADMIN), []);
  assert.deepEqual(payoutAdminActs(ready, FIN), []);
  const queued = { ...ready, needs_approval: false, awx: { queued: true, transfer_id: null, request_id: 'r1', claimed: true } };
  const rel = payoutAdminActs(queued, ADMIN);
  assert.deepEqual(rel.map((a) => a.name), ['payout_awx_release']);
  assert.equal(rel[0]!.fields![0]!.key, 'checked');
  assert.deepEqual(payoutAdminActs({ ...queued, awx: { ...queued.awx, transfer_id: 't1', status: 'PROCESSING' } }, ADMIN), []);
  // refused in Airwallex's own approval: still with Airwallex, an Admin takes it off once it is cancelled there
  assert.deepEqual(payoutAdminActs({ ...queued, awx: { ...queued.awx, transfer_id: 't1', status: 'APPROVAL_REJECTED' } }, ADMIN).map((a) => a.name), ['payout_awx_release']);
});
test('every Admin action the pages offer is on the Admin list, with only its own fields, and never on the staff list', () => {
  const offered = [...actsOf(moneyAdmin('draft', '2026-10-01', '2026-12-01', ADMIN)), ...actsOf(commissionAdmin(false, '2026-11-01', ADMIN)), ...actsOf(banksSwitch(true, ADMIN)), ...actsOf(reviewAdmin(ADMIN)),
    ...bankVerifyAct('b', false, ADMIN), ...payoutAdminActs({ ...ready, needs_approval: false, awx: { queued: true, transfer_id: null, request_id: 'r', claimed: true } }, ADMIN)];
  assert.equal(offered.length, 7);
  for (const a of offered) {
    assert.ok(a.admin && a.name in ADMIN_ACTIONS, a.name); assert.equal(a.name in ACTIONS, false, a.name);
    for (const k of [...Object.keys(a.values ?? {}), ...(a.fields ?? []).map((f) => f.key)]) assert.ok(k in ADMIN_ACTIONS[a.name]!, `${a.name}.${k}`);
  }
  assert.ok('payout_approve' in ACTIONS);
});
test('Admin values are shaped like the website forms', () => {
  const t = shapeAction('commission_tier_set', { min_devices: '5', per_device_cents: '12.50', junk: 1 }, ADMIN_ACTIONS);
  assert.deepEqual(t.ok && t.params, { min_devices: '5', per_device_cents: 1250 });
  assert.equal(shapeAction('outside_review_add', { rating: '9' }, ADMIN_ACTIONS).ok, false);
  assert.equal(shapeAction('payout_switch', { on: 'true' }, ADMIN_ACTIONS).ok, true);
  assert.equal(shapeAction('payout_switch', { on: 'maybe' }, ADMIN_ACTIONS).ok, false);
  assert.equal(shapeAction('payout_send', { id: '123e4567-e89b-12d3-a456-426614174000' }, ADMIN_ACTIONS).ok, false);
  assert.equal(shapeAction('constructor', {}, ADMIN_ACTIONS).ok, false);
});
test('copy has no long dashes', () => {
  const all = JSON.stringify([moneyAdmin('draft', '2026-10-01', '2026-12-01', ADMIN), commissionAdmin(false, '2026-11-01', ADMIN), banksSwitch(true, ADMIN), reviewAdmin(ADMIN), bankVerifyAct('b', false, ADMIN)]);
  assert.doesNotMatch(all, /[\u2013\u2014]/);
});
