import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cad } from './cad.ts';

test('dollars read well below, at and above zero', () => {
  assert.deepEqual([null, 0, -0, -2000, 125000, -20].map((c) => cad(c)), ['', '$0', '$0', '-$20', '$1,250', '$0']);
});
