import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { foundWords } from './found-words.ts';

test('the reason of a lower final offer starts with what was found, and stays empty when the price holds', () => {
  const d = { model_name: 'iPhone 13', unit_cents: 30000, final_unit_cents: 20000, note: ' Deep scratch ' };
  assert.equal(foundWords([d]), 'Deep scratch');
  assert.equal(foundWords([{ ...d, final_unit_cents: 30000 }]), '');
  assert.equal(foundWords([d, { ...d, model_name: 'Pixel 7', note: 'Cracked', final_unit_cents: null }, { ...d, missing: true }]), 'iPhone 13: Deep scratch; Pixel 7: Cracked');
});
