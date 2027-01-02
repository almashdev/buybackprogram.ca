import assert from 'node:assert/strict';
import test from 'node:test';
import { beforeTax, cents, filled, lineCents, missing, totals, typed, type Draft, type Line } from './doc.ts';

const line = (x: Partial<Line>): Line => ({ key: 1, description: 'Repair', quantity: '1', price: '10', hst: true, item_id: null, ...x });
const draft = (lines: Line[], x: Partial<Draft> = {}): Draft => ({ name: 'Sam Test', company: '', email: '', address: '', due_on: '', notes: '', lines, ...x });

test('amounts read as people write them', () => {
  assert.equal(cents('$1,250.00'), 125000); assert.equal(cents('12,50'), 1250); assert.equal(cents(''), null); assert.ok(Number.isNaN(cents('ten'))); assert.equal(typed('2.5'), 2.5); assert.equal(cents('-5'), -500);
});
test('a half cent rounds away from zero, as in the database', () => {
  assert.equal(lineCents(2.5, 33), 83); assert.equal(lineCents(0.5, 1), 1); assert.equal(lineCents(0.5, -1), -1); assert.equal(lineCents(1.1, 1999), 2199);
  // 100.00 and a 20.00 that has no HST: 13.00 on the first only
  assert.deepEqual(totals(draft([line({ price: '100' }), line({ price: '20', hst: false })]), 1300), { subtotal: 12000, hst: 1300, total: 13300 });
  assert.deepEqual(totals(draft([line({ price: '0.50' })]), 1300), { subtotal: 50, hst: 7, total: 57 });
  assert.equal(beforeTax(56500, 1300), 50000); assert.equal(beforeTax(56500, 0), 56500);
});
test('an empty line is left out, a half-filled one is named', () => {
  assert.equal(filled(draft([line({}), line({ description: ' ', price: '' })])).length, 1);
  assert.deepEqual(missing(draft([line({})])), []);
  assert.deepEqual(missing(draft([line({ description: '', price: '' })], { name: '' })), ['a name or a company', 'one line with a price']);
  assert.deepEqual(missing(draft([line({}), line({ price: 'x', quantity: '0' })], { email: 'sam@' })), ['a full email address', 'a quantity above zero on line 2', 'the price on line 2']);
});
