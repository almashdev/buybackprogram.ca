import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareGroups, deviceGroups, filterGroups, matches } from './groups.ts';
import type { Catalogue } from '../../server/site.ts';

const cat = { bulk_threshold: 10, quote_valid_days: 7, conditions: [], types: [
  { id: 'iphone', name: 'iPhone', plural: 'iPhones', models: [{ slug: 'iphone-18-pro', name: 'iPhone 18 Pro', storages: [], sizes: ['256GB'], top_cents: null }, { slug: 'iphone-15', name: 'iPhone 15', storages: ['128GB'], sizes: [], top_cents: 65000 }] },
  { id: 'other-android', name: 'Other Android', plural: 'other Android phones', models: [{ slug: 'oneplus-15', name: 'OnePlus 15', storages: [], sizes: [], top_cents: null }] }] } as Catalogue;

test('a priced model shows its best price, an unpriced one says ask us', () => {
  const g = deviceGroups(cat);
  assert.deepEqual(g[0]!.models.map((m) => m.note), ['ask us', 'up to $650']);
  assert.deepEqual(g.map((x) => x.title), ['iPhones', 'Other Android phones']);
});
test('the comparison list holds only models with a price', () => {
  assert.deepEqual(compareGroups(cat).map((g) => g.models.map((m) => m.name)), [['iPhone 15']]);
});
test('the box finds a model the way people type it', () => {
  for (const [name, typed] of [['iPhone 15 Pro', 'iphone15'], ['iPhone 15 Pro', '15 pro'], ['Samsung Galaxy S24+', 's24 plus'], ['Samsung Galaxy S24+', 's24+'], ['iPad Pro 13" M4', '13 inch'], ['Samsung Galaxy Z Fold 7', 'fold7']]) assert.ok(matches(name!, typed!), `${name}: ${typed}`);
  assert.equal(matches('iPhone 15', 'pixel'), false);
  assert.deepEqual(filterGroups(deviceGroups(cat), '15').map((g) => g.models.map((m) => m.name)), [['iPhone 15'], ['OnePlus 15']]);
  assert.equal(filterGroups(deviceGroups(cat), 'nokia').length, 0);
});
