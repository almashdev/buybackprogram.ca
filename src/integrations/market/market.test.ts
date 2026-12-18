import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSample } from './parse.ts';

const MODELS = [{ slug: 'iphone-16', name: 'iPhone 16' }, { slug: 'iphone-16-pro', name: 'iPhone 16 Pro' }, { slug: 'iphone-16-pro-max', name: 'iPhone 16 Pro Max' }];
const L = (title: string, conditionId = '3000') => ({ id: '1', title, cents: 64000, conditionId });

test('a clean listing becomes a sample with the model, storage and condition', () => {
  assert.deepEqual(toSample(L('Apple iPhone 16 128GB Unlocked Black'), MODELS), { model: 'iphone-16', storage: '128GB', condition: 'good', priceCents: 64000, ref: 'ebay-1' });
});
test('the longest model name wins', () => {
  assert.equal(toSample(L('iPhone 16 Pro Max 256 GB blue'), MODELS)?.model, 'iphone-16-pro-max');
  assert.equal(toSample(L('iPhone 16 Pro 256GB'), MODELS)?.model, 'iphone-16-pro');
});
test('parts, locked, cases and unknown conditions are dropped', () => {
  assert.equal(toSample(L('iPhone 16 128GB for parts'), MODELS), null);
  assert.equal(toSample(L('iPhone 16 128GB iCloud locked'), MODELS), null);
  assert.equal(toSample(L('iPhone 16 case 128GB'), MODELS), null);
  assert.equal(toSample(L('iPhone 16 128GB', '7000'), MODELS), null);
  assert.equal(toSample(L('iPhone 16 unlocked'), MODELS), null);
});
test('open box counts as like new', () => {
  assert.equal(toSample(L('iPhone 16 128GB open box', '1500'), MODELS)?.condition, 'like-new');
});
