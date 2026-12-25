import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, rankItems } from '@almash/kit/search';
import { exactFirst, GROUPS, searchItems } from './items.ts';

const items = searchItems([{ slug: 'iphone-13-pro-max', name: 'iPhone 13 Pro Max' }, { slug: 'iphone-13', name: 'iPhone 13' }, { slug: 'galaxy-s22', name: 'Galaxy S22' }]);

test('every item is a local path in a named group, listed once', () => {
  assert.deepEqual(checkItems(items, GROUPS), []);
});
test('typing finds a model price page and a help page', () => {
  assert.equal(rankItems(items, 'iphone 13')[0]?.h, '/worth/iphone-13');
  assert.equal(rankItems(items, 'how it works')[0]?.h, '/how-it-works');
});
test('the model typed in full comes before its Pro and Max, and the rest keep their order', () => {
  const rows = ['What is my iPhone 13 Pro Max worth?', 'What is my iPhone 13 worth?', 'Get your iPhone ready'].map((title) => ({ title }));
  assert.deepEqual(exactFirst(rows, ' iPhone 13 ').map((r) => r.title), ['What is my iPhone 13 worth?', 'What is my iPhone 13 Pro Max worth?', 'Get your iPhone ready']);
  assert.deepEqual(exactFirst(rows, 'ready'), rows);
});
