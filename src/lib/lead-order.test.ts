import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hottestFirst } from './lead-order.ts';

test('leads stand hottest first, and the newest first of two as hot', () => {
  const rows = [{ id: 'new', intent_score: 10, created_at: '2027-01-02' }, { id: 'old hot', intent_score: 80, created_at: '2026-12-30' }, { id: 'new hot', intent_score: 80, created_at: '2027-01-01' }, { id: 'none', created_at: '2027-01-02' }];
  assert.deepEqual(hottestFirst(rows).map((r) => r.id), ['new hot', 'old hot', 'new', 'none']);
  assert.equal(rows[0]!.id, 'new', 'the list given is left as it was');
});
