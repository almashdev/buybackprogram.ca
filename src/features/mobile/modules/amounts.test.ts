import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dollarsToCents as ops } from './staff-ops-shape.ts';
import { dollarsToCents as sales } from './staff-sales-shape.ts';

test('an amount means what the person wrote: 12,50 is 12.50 and $1,250 is 1250', () => {
  for (const cents of [ops, sales]) { assert.equal(cents('12,50'), 1250); assert.equal(cents('$1,250'), 125000); assert.equal(cents('1,250.75'), 125075); assert.equal(cents('-12,5'), -1250); }
});
test('no price is read by taking its commas out: the kit amountText reads it', () => {
  for (const dir of ['../../../../src/', '../../../../apps/buyback-native/src/'].map((x) => new URL(x, import.meta.url).pathname)) {
    for (const file of readdirSync(dir, { recursive: true }).map(String).filter((x) => /\.tsx?$/.test(x) && !x.includes('.test.'))) assert.doesNotMatch(readFileSync(dir + file, 'utf8'), /replace\(\/\[[$\\s]*,[$\\s]*\]\/g, ''\)/, file);
  }
});
