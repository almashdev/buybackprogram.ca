import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMeta } from '@almash/kit/src/seo/meta.ts';
import type { Catalogue, SiteFacts } from '@/server/site';
import { hubCities, typeCrumb, typeHub, typePaths, TYPE_IDS } from './type-hub.ts';

const s = { payout_methods_text: 'Interac e-Transfer', payout_time_text: 'within one business day of you accepting the final offer', quote_valid_days: 7, bulk_threshold: 10, reply_time_text: 'within 2 hours', site_area: 'Toronto' } as SiteFacts;
const m = (n: number, top: number | null) => ({ slug: `m-${n}`, name: `Model ${n}`, storages: top ? ['128GB'] : [], sizes: ['128GB'], top_cents: top });
const cat = { conditions: [], bulk_threshold: 10, quote_valid_days: 7, types: TYPE_IDS.map((id, i) => ({ id, name: id, plural: 'devices', models: i === 5 ? [m(1, 1000), m(2, null)] : [m(1, 10000), m(2, 123400), m(3, 50000), m(4, null)] })) } as Catalogue;

test('each type page has its own title and description of the right length, with and without a price', () => {
  const none = { ...cat, types: cat.types.map((t) => ({ ...t, models: [m(9, null)] })) }; const titles = new Set<string>();
  for (const id of TYPE_IDS) { for (const c of [cat, none]) { const h = typeHub(c, s, id)!; assert.deepEqual(checkMeta({ title: h.title, description: h.description }), [], h.description); titles.add(h.title); } }
  assert.equal(titles.size, 6); assert.equal(typeHub(cat, s, 'watch'), null);
});
test('prices come from the table: the top one leads, a model with no price is listed and never given a number', () => {
  const h = typeHub(cat, s, 'iphone')!; assert.deepEqual(h.priced.map((x) => x.name), ['Model 2', 'Model 3', 'Model 1']); assert.equal(h.models.length, 4);
  assert.match(h.faq[0]!.answer, /\$1,234, for the Model 2\./); assert.match(h.faq[1]!.answer, /4 models\. 3 of them have an online price/); assert.doesNotMatch(JSON.stringify(h.faq), /Model 4/);
  const none = typeHub({ ...cat, types: [{ id: 'iphone', name: 'iPhone', plural: 'iPhones', models: [m(9, null)] }] }, s, 'iphone')!; assert.doesNotMatch(JSON.stringify(none), /\$\d/); assert.equal(none.index, false);
});
test('a type is in the sitemap from three priced models', () => assert.deepEqual(typePaths(cat), TYPE_IDS.slice(0, 5).map((id) => `/sell-${id}`)));
test('cities are the biggest in Canada and the trail points at the type page', () => {
  const c = hubCities('iphone', 3); assert.equal(c.length, 3); assert.match(c[0]!.href, /^\/in\/canada-ontario-toronto#t-iphone$/);
  assert.deepEqual(typeCrumb({ type: 'ipad' }), ['iPad', '/sell-ipad']); assert.deepEqual(typeCrumb({ type: 'watch' }), ['Devices we buy', '/devices']);
});
