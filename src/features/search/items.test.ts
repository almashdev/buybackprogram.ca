import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, rankItems } from '@almash/kit/search';
import { GROUPS, searchItems } from './items.ts';

const items = searchItems([{ slug: 'iphone-13-pro-max', name: 'iPhone 13 Pro Max' }, { slug: 'iphone-13', name: 'iPhone 13' }, { slug: 'galaxy-s22', name: 'Galaxy S22' }]);

test('every item is a local path in a named group, listed once', () => {
  assert.deepEqual(checkItems(items, GROUPS), []);
});
test('typing finds a model price page and a help page', () => {
  assert.equal(rankItems(items, 'iphone 13')[0]?.h, '/worth/iphone-13');
  assert.equal(rankItems(items, 'how it works')[0]?.h, '/how-it-works');
});
