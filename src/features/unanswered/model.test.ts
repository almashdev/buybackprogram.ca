import test from 'node:test';
import assert from 'node:assert/strict';
import { sortUnanswered, waitWords } from './model.ts';

test('waiting time reads in words', () => {
  assert.equal(waitWords(5), '5 min');
  assert.equal(waitWords(135), '2 h 15 min');
  assert.equal(waitWords(1500), '1 d 1 h');
  assert.equal(waitWords(-3), '0 min');
});
test('chats come first, then the longest wait', () => {
  const rows = [{ kind: 'lead', waiting_since: '2026-12-01T10:00:00Z' }, { kind: 'chat', waiting_since: '2026-12-01T12:00:00Z' }, { kind: 'lead', waiting_since: '2026-12-01T08:00:00Z' }];
  assert.deepEqual(sortUnanswered(rows).map((r) => r.waiting_since), ['2026-12-01T12:00:00Z', '2026-12-01T08:00:00Z', '2026-12-01T10:00:00Z']);
});
