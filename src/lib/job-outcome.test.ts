import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NOT_SET_UP, didWords, outcomeOf } from './job-outcome.ts';

test('a run says how many it did, or why it could not', () => {
  assert.deepEqual(outcomeOf(3), { done: 3, note: null, idle: false });
  assert.deepEqual(outcomeOf({ sent: 2, failed: 1 }), { done: 2, note: null, idle: false });
  assert.deepEqual(outcomeOf({ done: 0, idle: NOT_SET_UP }), { done: 0, note: NOT_SET_UP, idle: true });
  assert.deepEqual(outcomeOf({ added: 0, note: 'eBay: failed.' }), { done: 0, note: 'eBay: failed.', idle: false });
  for (const none of [undefined, null, 'ok', [], {}]) assert.equal(outcomeOf(none).done, null);
});
test('the words of the jobs table', () => {
  assert.equal(didWords({ done: 1 }), '1 done');
  assert.equal(didWords({ done: 0, note: NOT_SET_UP }), NOT_SET_UP);
  assert.equal(didWords({ done: 0 }), 'Nothing to do');
  assert.equal(didWords({}), 'Finished');
});
