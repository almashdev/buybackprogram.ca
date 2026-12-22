import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceGaps } from './price-gaps.ts';

const p = (storage: string, condition: string, label: string, dollars: number) => ({ storage, condition, label, price_cents: dollars * 100 });
test('the gaps come from the price table and nothing is guessed', () => {
  const out = priceGaps('Test Phone', 'a', [p('64GB', 'new', 'Like new', 185), p('64GB', 'broken', 'Broken or cracked', 85), p('128GB', 'new', 'Like new', 200), p('128GB', 'broken', 'Broken or cracked', 90)]);
  assert.equal(out[0]!.answer, '64GB: $100 between like new ($185) and broken or cracked ($85). 128GB: $110 between like new ($200) and broken or cracked ($90).');
  assert.equal(out[1]!.answer, 'Yes. In like new condition the 128GB Test Phone pays $15 more than the 64GB: 64GB $185, 128GB $200.');
  assert.deepEqual(priceGaps('Test Phone', 'a', []), []);
  assert.deepEqual(priceGaps('Test Phone', 'a', [p('64GB', 'new', 'Like new', 185)]), []);
});
