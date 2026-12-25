import { test } from 'node:test';
import assert from 'node:assert/strict';
import { investorFeed } from '@almash/kit/investor';
import { deck } from './deck.ts';
import { investorNews } from './investor-news.ts';

test('investor news: every line passes the investor filter, newest first, and none is written for the build team', () => {
  const feed = investorFeed(investorNews);
  assert.deepEqual(feed.map((f) => [f.id, f.title, f.points]), investorNews.map((n) => [n.id, n.title, n.points]));
  assert.doesNotMatch(JSON.stringify(investorNews), /docs\/|\.md\b|\bkit\b|\bport\b|reference platform|\bdeployed\b/i);
});
test('nothing is called live before the site opens', () => {
  for (const x of [investorNews, deck.slides.map((s) => ({ ...s, note: '' }))]) assert.doesNotMatch(JSON.stringify(x), /\b(is|are|now|went|goes) live\b/i);
});
