import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readKinds, tickKind } from './news.ts';
import { newsLines } from './news-stats.ts';

test('every kind, a list without repeats, and nothing else', () => {
  assert.equal(readKinds('all'), 'all');
  assert.deepEqual(readKinds(['iphone', 'ipad', 'iphone']), ['iphone', 'ipad']);
  for (const bad of [[], null, undefined, 'iphone', ['iPhone!'], [1], Array(21).fill('ipad')]) assert.equal(readKinds(bad), null);
});
test('every kind and single kinds take each other\'s place', () => {
  assert.deepEqual(tickKind('all', 'ipad'), ['ipad']);
  assert.deepEqual(tickKind(['ipad'], 'iphone'), ['ipad', 'iphone']);
  assert.deepEqual(tickKind(['ipad', 'iphone'], 'ipad'), ['iphone']);
  assert.equal(tickKind(['ipad'], 'all'), 'all');
  assert.deepEqual(tickKind('all', 'all'), []);
});
test('staff read how many people wait and when the last email went', () => {
  const s = { open: true, people: 2, waiting: 1, kinds: [{ label: 'iPhone', n: 2 }, { label: 'iPad', n: 0 }], last_at: '2027-01-04T17:05:00Z', last_people: 1 };
  const l = newsLines(s);
  assert.match(l[0]!, /^2 people get .+ 1 person still has to press/); assert.equal(l[1], 'By kind: iPhone 2.'); assert.match(l[2]!, /^Last email: .+, to 1 person\.$/);
  assert.deepEqual(newsLines({ ...s, open: false, people: 0, waiting: 0, kinds: [], last_at: null }).length, 3);
});
