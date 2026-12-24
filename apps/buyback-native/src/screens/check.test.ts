import test from 'node:test';
import assert from 'node:assert/strict';
import { askFor, differs, needOf, nextOpen } from './check.ts';
import type { Item, StaffResult } from '../api.ts';

const item = (x: Partial<Item> = {}): Item => ({ key: 'a', section: 'S', label: 'Label', help: null, widget: 'confirm', choices: [], blocking: false, photo: 'never', scale: false, mirrors: null, ...x });
const res = (x: Partial<StaffResult> = {}): StaffResult => ({ outcome: 'pass', choice: null, doc_ids: [], ...x });
test('a staff check says what it still needs, in the order the database asks for it', () => {
  assert.equal(needOf(item(), undefined), 'an answer');
  assert.equal(needOf(item(), res()), null);
  assert.equal(needOf(item({ photo: 'always' }), res()), 'its photo');
  assert.equal(needOf(item({ photo: 'on_fail' }), res()), null);
  assert.equal(needOf(item({ photo: 'on_fail' }), res({ outcome: 'fail' })), 'a photo of the problem');
  assert.match(needOf(item({ photo: 'on_fail', scale: true }), res({ outcome: 'fail', doc_ids: ['x'] }))!, /ruler or coin/);
  assert.equal(needOf(item({ photo: 'on_fail', scale: true }), res({ outcome: 'fail', doc_ids: ['x'], scale_shown: true })), null);
  assert.equal(needOf(item({ photo: 'always' }), res({ outcome: 'skipped' })), null);
});
test('a check the seller answered the other way is tested twice', () => {
  assert.equal(differs(res(), 'fail'), true); assert.equal(differs(res(), 'skipped'), false); assert.equal(differs(res({ outcome: 'na' }), 'pass'), false);
  assert.match(needOf(item(), res(), 'fail')!, /second test/); assert.equal(needOf(item(), res({ retested: true }), 'fail'), null);
});
test('the next open check is found after this one, then from the start', () => {
  const open = (l: number[]) => (k: number) => l.includes(k);
  assert.equal(nextOpen(5, open([1, 3]), 2), 3); assert.equal(nextOpen(5, open([1]), 2), 1); assert.equal(nextOpen(5, open([]), 2), 5);
});
test('every check has a question', () => { assert.match(askFor({ widget: 'speaker', label: 'x' }).q, /speaker/); assert.equal(askFor({ widget: 'new_kind', label: 'It rings' }).q, 'It rings?'); });
