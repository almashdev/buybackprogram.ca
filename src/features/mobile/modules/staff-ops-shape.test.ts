import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, MONEY_ACTIONS, cad, csvCell, dollarsToCents, isMonth, shapeAction } from './staff-ops-shape.ts';

const ID = '123e4567-e89b-12d3-a456-426614174000';
test('dollars become whole cents like the website forms', () => {
  assert.equal(dollarsToCents('$1,234.50'), 123450);
  assert.equal(dollarsToCents(' 12 '), 1200);
  assert.equal(dollarsToCents('abc'), null);
});
test('an unknown action is refused, and a known one keeps only its own fields', () => {
  assert.equal(shapeAction('admin_do', {}).ok, false);
  assert.equal(shapeAction('constructor', {}).ok, false);
  assert.equal(shapeAction('toString', {}).ok, false);
  const r = shapeAction('payout_prepare', { id: ID, amount_cents: 99999, extra: 'x' });
  assert.deepEqual(r.ok && r.params, { id: ID });
  for (const n of ['payout_send', 'payout_fail', 'payout_awx_queue']) { assert.equal(shapeAction(n, { id: ID }).ok, false, n); assert.equal(n in ACTIONS, false, n); }
});
test('ids, dates, choices and money are checked', () => {
  assert.equal(shapeAction('payout_prepare', { id: 'nope' }).ok, false);
  assert.equal(shapeAction('expense_add', { spent_on: '12/31/2026' }).ok, false);
  assert.equal(shapeAction('expense_add', { paid_from: '9999' }).ok, false);
  assert.equal(shapeAction('expense_add', { amount_cents: 'lots' }).ok, false);
  const r = shapeAction('expense_add', { spent_on: '2026-12-01', category: 'rent', amount_cents: '1,200.40', tax_cents: '', paid_from: '1010', vendor: 'Landlord' });
  assert.deepEqual(r.ok && r.params, { spent_on: '2026-12-01', category: 'rent', amount_cents: 120040, paid_from: '1010', vendor: 'Landlord' });
});
test('booleans keep false, so a rejection is a rejection', () => {
  const r = shapeAction('identity_review', { id: ID, approve: false, reason: 'Blurred' });
  assert.deepEqual(r.ok && r.params, { id: ID, approve: false, reason: 'Blurred' });
  assert.deepEqual((shapeAction('review_decide', { id: ID, publish: 'true' }) as { params: unknown }).params, { id: ID, publish: true });
});
test('no admin-only or money-out-without-a-record action is on the list', () => {
  for (const n of ['payout_awx_release', 'payout_bank_verify', 'payout_switch', 'commission_lock', 'statement_finalise', 'outside_review_add']) assert.equal(n in ACTIONS, false, n);
});
test('words and csv cells match the website', () => {
  assert.equal(cad(123450), '$1,235');
  assert.equal(cad(null), '');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(isMonth('2026-12-01'), true);
  assert.equal(isMonth('2026-12-05'), false);
});
test('money out is shaped only on its own list, with the website form fields', () => {
  assert.deepEqual(Object.keys(MONEY_ACTIONS).sort(), ['payout_awx_queue', 'payout_fail', 'payout_run_approve', 'payout_run_pay', 'payout_send']);
  const r = shapeAction('payout_send', { id: ID, reference: ' REF-1 ', amount_cents: 5, extra: 'x' }, MONEY_ACTIONS);
  assert.deepEqual(r.ok && r.params, { id: ID, reference: 'REF-1' });
  assert.deepEqual((shapeAction('payout_fail', { id: ID, reason: 'Bounced' }, MONEY_ACTIONS) as { params: unknown }).params, { id: ID, reason: 'Bounced' });
  assert.equal(shapeAction('payout_send', { id: 'nope' }, MONEY_ACTIONS).ok, false);
  assert.equal(shapeAction('payout_prepare', { id: ID }, MONEY_ACTIONS).ok, false);
  assert.equal(shapeAction('constructor', {}, MONEY_ACTIONS).ok, false);
});
