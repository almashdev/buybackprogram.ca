import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actValues, doPath, filterBlocks, missing, pagePath, type Block } from './model.ts';

test('page paths carry only the set query values', () => {
  assert.equal(pagePath('money', { month: '2026-12-01', view: undefined }), '/staff/ops/page/money?month=2026-12-01');
  assert.equal(pagePath('risk', {}), '/staff/ops/page/risk');
});
test('search keeps matching rows and drops empty blocks', () => {
  const blocks: Block[] = [{ t: 'list', title: 'L', empty: '', items: [{ key: '1', title: 'BB-AAA111' }, { key: '2', title: 'BB-BBB222', lines: ['Pat'] }] }, { t: 'text', text: 'x' }, { t: 'table', title: 'T', head: ['a'], rows: [['one'], ['two']], empty: '' }];
  const r = filterBlocks(blocks, 'pat');
  assert.equal(r.length, 1);
  assert.equal((r[0] as Extract<Block, { t: 'list' }>).items.length, 1);
  assert.equal(filterBlocks(blocks, ' ').length, 3);
});
test('an action sends its fixed values and what was typed', () => {
  const a = { name: 'payout_send', label: 'Mark as sent', done: 'Sent.', values: { id: 'x' }, fields: [{ key: 'reference', label: 'Bank reference', kind: 'text' as const, required: true }, { key: 'note', label: 'Note', kind: 'text' as const }] };
  assert.equal(missing(a, {}), 'Fill in: Bank reference');
  assert.equal(missing(a, { reference: 'R-1' }), null);
  assert.deepEqual(actValues(a, { reference: 'R-1', note: '' }), { id: 'x', reference: 'R-1' });
});
test('a money action never goes to the plain route', () => {
  assert.equal(doPath({ name: 'payout_send', label: 'x', done: 'y', money: true }), '/staff/ops/money/do');
  assert.equal(doPath({ name: 'payout_prepare', label: 'x', done: 'y' }), '/staff/ops/do');
});
