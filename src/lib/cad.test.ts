import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cad, exact } from './cad.ts';

test('dollars read well below, at and above zero', () => {
  assert.deepEqual([null, 0, -0, -2000, 125000, -20].map((c) => cad(c)), ['', '$0', '$0', '-$20', '$1,250', '$0']);
});

test('a payout or a tip keeps its cents', () => {
  assert.deepEqual([null, 0, 2000, 2001, 28499, 125050, -2005, 5].map((c) => exact(c)), ['', '$0', '$20', '$20.01', '$284.99', '$1,250.50', '-$20.05', '$0.05']);
});
