import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchPattern } from './registry.ts';

test('matchPattern', () => {
  assert.deepEqual(matchPattern('/content', '/content'), {});
  assert.deepEqual(matchPattern('/seller/sales/:id', '/seller/sales/abc-1'), { id: 'abc-1' });
  assert.equal(matchPattern('/seller/sales/:id', '/seller/sales'), null);
  assert.equal(matchPattern('/seller/sales/:id', '/seller/sales/a/b'), null);
  assert.deepEqual(matchPattern('/page/*path', '/page/sell/iphone-15/toronto'), { path: 'sell/iphone-15/toronto' });
  assert.equal(matchPattern('/page/*path', '/page'), null);
});
