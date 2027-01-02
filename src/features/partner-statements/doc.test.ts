import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMonthKey, outcome, stateOf, sums, type Statement } from './doc.ts';
import { shapePartner } from '../mobile/modules/seller-shape.ts';

const st = (x: Partial<Statement> = {}): Statement => ({ month: '2026-12-01', lines: [{ kind: 'earning', label: 'iPhone 15', on: '2026-12-10', cents: 5000, why: null }, { kind: 'waiting', label: 'iPhone 13', on: '2026-12-12', cents: 1500, why: 'The payment came back' }], earned_cents: 5000, correction_cents: 0, carried_cents: 0, waiting_cents: 1500, net_cents: 5000, pay_cents: 5000, carried_out_cents: 0, min_cents: 2500, approved_at: '2027-01-04T15:00:00Z', paid_at: null, paid_ref: null, ...x });
test('a statement says what happens with the money', () => {
  assert.equal(outcome(st()), 'To pay: $50.00.');
  assert.equal(outcome(st({ paid_at: '2027-01-05T15:00:00Z', paid_ref: 'CA1' })), 'Paid $50.00 on January 5, 2027, reference CA1.');
  assert.equal(outcome(st({ pay_cents: 0, carried_out_cents: 1200 })), '$12.00 moves to the next statement: we pay from $25.00.');
  assert.equal(outcome(st({ pay_cents: 0, carried_out_cents: -700 })), '$7.00 comes off the next statement.');
});
test('the sums leave out what is zero and keep what waits apart', () => {
  assert.deepEqual(sums(st({ carried_cents: 1000, net_cents: 6000 })), [['Earned', '$50.00'], ['Carried from before', '$10.00'], ['Total', '$60.00'], ['Not counted yet', '$15.00']]);
});
test('the state in a list', () => {
  assert.equal(stateOf({ status: 'approved', paid_at: null, pay_cents: 0 }).text, 'carried over');
  assert.equal(stateOf({ status: 'approved', paid_at: null, pay_cents: 1 }).text, 'to pay');
  assert.equal(stateOf({ status: 'checked', paid_at: null, pay_cents: 1 }).text, 'to approve');
});
test('a month in an address', () => { assert.ok(isMonthKey('2026-12')); for (const v of ['2026-13', '2026-1', '', '1999-01']) assert.ok(!isMonthKey(v), v); });
test('the partner page in the app has each statement with its lines and its PDF', () => {
  const p = shapePartner({ name: 'Example Repair', slug: 'example', commission_cents: 1000, active: true, leads_30d: 0, leads: 0, owed_cents: 0, paid_cents: 0, earnings: [], statements: [st()] }, 'https://example.test', 'abc');
  assert.equal(p.statements[0]!.pdf, 'https://example.test/partner/abc/statement/2026-12/pdf');
  assert.deepEqual(p.statements[0]!.rows[1], { left: 'iPhone 13, December 12, 2026, not counted yet: The payment came back', right: '$15.00' });
});
