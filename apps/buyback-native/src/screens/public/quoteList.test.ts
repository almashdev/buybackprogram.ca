import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askNote, kindOf, lineDetail, readRefs, refOf, summaryOf, type QuoteLine, type QuoteList } from './quoteList.ts';

const line = (o: Partial<QuoteLine> = {}): QuoteLine => ({ quote_id: 'q1', model: 'iphone-13', storage: '128GB', condition: 'good', carrier_locked: false, quantity: 1, ask_us: false, model_name: 'iPhone 13', condition_label: 'Good', unit_price_cents: 30500, valid_until: null, ...o });
const list = (o: Partial<QuoteList> = {}): QuoteList => ({ lines: [line()], total_cents: 30500, devices: 1, ask_us_devices: 0, valid_until: null, threshold: 10, route: 'online', title: 'iPhone 13', ...o });
test('the phone keeps which devices and never a price', () => {
  assert.deepEqual(readRefs(JSON.stringify([line()])), [refOf(line())]);
  assert.ok(!('unit_price_cents' in refOf(line())));
  assert.deepEqual(readRefs('{broken'), []); assert.deepEqual(readRefs(null), []); assert.deepEqual(readRefs('[{"model":1}]'), []);
});
test('what the send button makes', () => {
  assert.equal(kindOf(list()), 'sell'); assert.equal(kindOf(list({ route: 'business', devices: 12 })), 'bulk'); assert.equal(kindOf(list({ ask_us_devices: 1, total_cents: 0 })), 'ask_us');
});
test('words', () => {
  assert.equal(lineDetail(line({ carrier_locked: true })), '128GB, Good, carrier locked');
  assert.equal(askNote(list()), ''); assert.match(askNote(list({ devices: 3, ask_us_devices: 2 })), /^2 devices/);
  assert.equal(summaryOf(list()), '$305 for your iPhone 13. This quote is carried into your request.');
  assert.match(summaryOf(list({ route: 'business', devices: 12, ask_us_devices: 1 })), /^Your list of 12 devices, \$305 at today's prices, goes with .*One device has no price/);
});
