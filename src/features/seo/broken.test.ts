import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMeta } from '@almash/kit/src/seo/meta.ts';
import type { SiteFacts } from '@/server/site';
import { BROKEN, brokenFaq, brokenGrade } from './broken.ts';
import { ways, WAYS_HEAD } from './ways.ts';

const s = { payout_methods_text: 'Interac e-Transfer', payout_time_text: 'within one business day', quote_valid_days: 7, bulk_threshold: 10, reply_time_text: 'soon', site_area: 'Toronto', dropoff_enabled: false } as SiteFacts;

test('the broken page has a title, description and answers of its own, from the grading table and the FAQ', () => {
  assert.deepEqual(checkMeta({ title: BROKEN.title, description: BROKEN.description }), []);
  assert.equal(brokenGrade({ conditions: [] }), null);
  const qa = brokenFaq(s); assert.equal(new Set(qa.map((q) => q.question)).size, 5);
  assert.doesNotMatch(JSON.stringify(qa), /\$\d/);
});
test('the three ways table is square, says our own terms and no figure for anyone else', () => {
  const rows = ways(s); for (const r of rows) assert.equal(r.length, WAYS_HEAD.length);
  assert.match(JSON.stringify(rows), /Interac e-Transfer, within one business day/); assert.doesNotMatch(JSON.stringify(rows), /\$\d|drop-off/);
  assert.match(JSON.stringify(ways({ ...s, dropoff_enabled: true })), /drop-off/);
});
