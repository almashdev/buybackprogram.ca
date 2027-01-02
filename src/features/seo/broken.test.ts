import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMeta } from '@almash/kit/src/seo/meta.ts';
import type { SiteFacts } from '@/server/site';
import { BROKEN, brokenFaq, brokenGrade, brokenGroups } from './broken.ts';
import { ways, WAYS_HEAD } from './ways.ts';

const s = { payout_methods_text: 'Interac e-Transfer', payout_time_text: 'within one business day', quote_valid_days: 7, bulk_threshold: 10, reply_time_text: 'soon', site_area: 'Toronto', dropoff_enabled: false } as SiteFacts;

test('the broken page has a title, description and answers of its own, from the grading table and the FAQ', () => {
  assert.deepEqual(checkMeta({ title: BROKEN.title, description: BROKEN.description }), []);
  assert.equal(brokenGrade({ conditions: [] }), null);
  const qa = brokenFaq(s); assert.equal(new Set(qa.map((q) => q.question)).size, 5);
  assert.doesNotMatch(JSON.stringify(qa), /\$\d/);
});
test('the broken page lists every model with no best-condition price beside it', () => {
  const cat = { types: [{ id: 'iphone', name: 'iPhone', plural: 'iPhones', models: [{ slug: 'iphone-13', name: 'iPhone 13', storages: ['128GB'], top_cents: 40000 }] }], conditions: [], bulk_threshold: 10, quote_valid_days: 7 };
  assert.deepEqual(brokenGroups(cat)[0]!.models, [{ name: 'iPhone 13', href: '/worth/iphone-13' }]);
});
test('the three ways table is square, says our own terms and no figure for anyone else', () => {
  const rows = ways(s); for (const r of rows) assert.equal(r.length, WAYS_HEAD.length);
  assert.match(JSON.stringify(rows), /Interac e-Transfer, within one business day/); assert.doesNotMatch(JSON.stringify(rows), /\$\d|drop-off/);
  assert.match(JSON.stringify(ways({ ...s, dropoff_enabled: true })), /drop-off/);
});
