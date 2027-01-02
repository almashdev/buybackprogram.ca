import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sentWords, waitsParams } from './waits.ts';

test('after Send the page says who got it and who did not', () => {
  assert.match(sentWords({ sent: 1, left: 0 }), /^Sent to 1 person\. They still wait/);
  assert.match(sentWords({ sent: 2, left: 1 }), /^Sent to 2 people\. 1 person got nothing/);
  assert.match(sentWords({ sent: 0, left: 3 }), /^Nobody was written to/);
});
test('what the phone sends is a list of ids and the version it read', () => {
  assert.deepEqual(waitsParams({ ids: ['a', 3, 'b'], version: 'v' }), { ids: ['a', 'b'], version: 'v' });
  assert.deepEqual(waitsParams(null), { ids: [], version: '' });
});
