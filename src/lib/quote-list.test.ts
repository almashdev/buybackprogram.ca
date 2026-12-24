import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanItems, leadKindOf, leadItems, lineDetail, priceRows, refOf, WATCH_CONSENT } from './quote-list.ts';

const ok = { model: 'iphone-13', storage: '128GB', condition: 'good', carrier_locked: false, quantity: 2 };
test('a price sent by the browser is dropped, the device is kept', () => {
  assert.deepEqual(cleanItems([{ ...ok, unit_price_cents: 999999, line_cents: 1, quote_id: 'nope' }]), [ok]);
  const id = '00000000-0000-4000-8000-000000000001';
  assert.equal(cleanItems([{ ...ok, quote_id: id }])![0]!.quote_id, id);
});
test('a line that is not a device refuses the list', () => {
  for (const bad of [{ ...ok, model: '../x' }, { ...ok, condition: 'mint' }, { ...ok, storage: 'big' }, { ...ok, quantity: 0 }, { ...ok, quantity: 1.5 }, { ...ok, quantity: 99999 }, null, 'x']) assert.equal(cleanItems([ok, bad]), null);
  assert.equal(cleanItems([]), null); assert.equal(cleanItems('x'), null); assert.equal(cleanItems(Array(101).fill(ok)), null);
});
test('a model with no storage choice is allowed (it is an ask-us line)', () => assert.equal(cleanItems([{ ...ok, storage: '' }])![0]!.storage, null));
test('the send button follows the threshold and the prices', () => {
  assert.equal(leadKindOf({ route: 'business', devices: 12, ask_us_devices: 12 }), 'bulk');
  assert.equal(leadKindOf({ route: 'online', devices: 2, ask_us_devices: 2 }), 'ask_us');
  assert.equal(leadKindOf({ route: 'online', devices: 3, ask_us_devices: 1 }), 'sell');
});
test('words and references', () => {
  assert.equal(lineDetail({ storage: '128GB', condition_label: 'Good', carrier_locked: true }), '128GB, Good, carrier locked');
  assert.deepEqual(refOf({ ...ok, quote_id: null }), ok);
  assert.ok(WATCH_CONSENT.length >= 20 && WATCH_CONSENT.length <= 300);
});
test('the same list sent twice is about the same thing; a contact form never carries a list', () => {
  const a = leadItems({ items: [ok] }, 'sell'), b = leadItems({ items: [{ ...ok, unit_price_cents: 5 }] }, 'sell');
  assert.equal(a.about, b.about); assert.notEqual(a.about, leadItems({ items: [{ ...ok, quantity: 3 }] }, 'sell').about);
  assert.equal(leadItems({ items: [ok] }, 'contact').items, null); assert.equal(leadItems({ items: [{}] }, 'sell').items, undefined);
  assert.equal(leadItems({ quote_id: 'q1' }, 'sell').about, 'q1');
});
test('the devices of a sale: equal ones in one row, and only a changed price shows the first one', () => {
  const d = (o: object) => ({ model_name: 'iPhone 13', storage: '128GB', quoted: 'Good', graded: null, unit_cents: 30000, final_unit_cents: null, ...o });
  assert.deepEqual(priceRows([d({}), d({}), d({ model_name: 'iPad Air', unit_cents: 20000 })]).map((r) => [r.name, r.cents, r.each]), [['iPhone 13 x 2', 30000, true], ['iPad Air', 20000, false]]);
  assert.deepEqual(priceRows([d({ graded: 'Good', final_unit_cents: 30000 }), d({ graded: 'Fair', final_unit_cents: 25000 }), d({ missing: true })], true).map((r) => [r.cents, r.was_cents]), [[30000, null], [25000, 30000], [0, 30000]]);
});
