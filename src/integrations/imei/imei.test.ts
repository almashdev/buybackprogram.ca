import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeCheck } from './fake.ts';

test('the fake flags an IMEI ending in 0000 and clears the rest', () => {
  assert.equal(fakeCheck('353456789010000').result, 'flagged');
  assert.equal(fakeCheck('352099001761481').result, 'clear');
});
