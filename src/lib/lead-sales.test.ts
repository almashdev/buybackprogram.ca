import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayOffer, mayReopen, maySignAgain, ownSales } from './lead-sales.ts';
const s = (status: string, lead = true) => ({ id: status, code: 'BB-1', status, lead });

test('a request takes a new offer only when every sale of it is over', () => {
  assert.equal(mayOffer('contacted', []), true);
  assert.equal(mayOffer('lost', []), false);
  assert.equal(mayOffer('won', [s('returned')]), true);
  assert.equal(mayOffer('lost', [s('cancelled'), s('expired')]), true);
  assert.equal(mayOffer('spam', [s('cancelled')]), false);
  for (const open of ['requested', 'offered', 'accepted', 'received', 'return_due', 'paid_out', 'closed']) assert.equal(mayOffer('contacted', [s(open), s('cancelled')]), false, open);
});
test('only the sales of this request count', () => assert.deepEqual(ownSales([s('offered', false), s('cancelled')]).map((x) => x.status), ['cancelled']));
test('an ended offer is not opened again beside a newer or an open one', () => {
  assert.equal(mayReopen([]), true);
  assert.equal(mayReopen([{ status: 'cancelled', newer: false }]), true);
  assert.equal(mayReopen([{ status: 'cancelled', newer: true }]), false);
  assert.equal(mayReopen([{ status: 'offered', newer: false }]), false);
});
test('Sales, Finance and Admin ask for a new signature, until the sale is paid', () => {
  for (const r of ['admin', 'sales', 'finance']) assert.equal(maySignAgain(r, { status: 'received', signed: {} }), true);
  assert.equal(maySignAgain('intake', { status: 'received', signed: {} }), false);
  assert.equal(maySignAgain('sales', { status: 'received', signed: null }), false);
  assert.equal(maySignAgain('sales', { status: 'received', signed: null, sign_again: {} }), true);
  for (const st of ['offered', 'paid_out', 'closed', 'return_due', 'cancelled']) assert.equal(maySignAgain('sales', { status: st, signed: {} }), false, st);
});
