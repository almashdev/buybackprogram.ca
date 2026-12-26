import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { contactOpen, noEmail, noText } from './seller-reach.ts';

const s = { status: 'offered', email: 'a@people.example', phone: '•••• 0142', seller_id: null };
test('a button that would be refused is replaced by its reason', () => {
  assert.deepEqual([noEmail(s), noText(s)], [null, null]);
  assert.match(noText({ ...s, phone: null }) ?? '', /no mobile number/);
  assert.match(noText({ ...s, status: 'returned' }) ?? '', /finished/);
  assert.match(noEmail({ ...s, email: null, status: 'requested' }) ?? '', /Add it below/);
  assert.doesNotMatch(noEmail({ ...s, email: null, status: 'cancelled' }) ?? '', /below/);
});
test('details open only before the offer goes out and before the seller has an account', () => {
  assert.deepEqual(['requested', 'expired', 'declined', 'offered', 'accepted'].map((status) => contactOpen({ ...s, status })), [true, true, true, false, false]);
  assert.equal(contactOpen({ ...s, status: 'expired', seller_id: 'x' }), false);
});
