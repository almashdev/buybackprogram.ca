import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, splitPath, isExternal } from './routes.ts';

const map = { '/': 'Home', '/sell/[model]': 'Model', '/sell/[model]/[place]': 'ModelPlace', '/staff/leads/[id]': 'Lead', '/staff/leads': 'Leads', '/business/sell-iphone/[industry]/[[...place]]': 'BizPlace', '/[...slug]': 'Page', '/api-only': 'none: redirect only' };
test('static beats dynamic beats catch-all', () => {
  assert.equal(resolve(map, '/')?.screen, 'Home');
  assert.equal(resolve(map, '/sell/iphone-15')?.screen, 'Model');
  assert.deepEqual(resolve(map, '/sell/iphone-15/toronto')?.params, { model: 'iphone-15', place: 'toronto' });
  assert.equal(resolve(map, '/staff/leads')?.screen, 'Leads');
  assert.equal(resolve(map, '/staff/leads/abc')?.params.id, 'abc');
  assert.equal(resolve(map, '/something/else/deep')?.screen, 'Page');
  assert.equal(resolve(map, '/api-only')?.screen, 'Page');
});
test('optional catch-all takes zero or more segments', () => {
  assert.equal(resolve(map, '/business/sell-iphone/schools')?.params.place, '');
  assert.equal(resolve(map, '/business/sell-iphone/schools/toronto/downtown')?.params.place, 'toronto/downtown');
});
test('query and hash are split off, web addresses are external', () => {
  assert.deepEqual(splitPath('/a/b/?x=1&y=two#top'), { path: '/a/b', query: { x: '1', y: 'two' }, hash: 'top' });
  assert.ok(isExternal('https://x.test/a')); assert.ok(!isExternal('/a'));
});
