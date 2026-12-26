import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, pathOf, indexable, sellTwin, coreUrl, coreCount, addressable, casePaths, USE_CASES } from './grid.ts';
import { placeIndex, placeLabel, served } from './world.ts';

test('an address parses into model, storage, condition, use case and place', () => {
  assert.deepEqual(parse('offer', ['iphone-13', '128gb', 'good', 'for', 'students', 'in', 'canada-ontario-toronto']),
    { verb: 'offer', model: 'iphone-13', storage: '128gb', condition: 'good', use: 'students', place: 'canada-ontario-toronto' });
  assert.equal(pathOf(parse('trade-in', ['iphone-13', 'in', 'canada'])!), '/trade-in/iphone-13/in/canada');
});
test('bad addresses are refused: no place or use case, bad storage, unknown use case, unknown verb, stray segments', () => {
  assert.equal(parse('offer', ['iphone-13']), null);
  assert.equal(parse('offer', ['iphone-13', '12gb-x', 'good', 'in', 'canada']), null);
  assert.equal(parse('offer', ['iphone-13', '128gb', 'mint', 'in', 'canada']), null);
  assert.equal(parse('offer', ['iphone-13', 'for', 'pirates']), null);
  assert.equal(parse('sell', ['iphone-13', 'in', 'canada']), null);
  assert.equal(parse('offer', ['iphone-13', '128gb', 'in', 'canada']), null);
});
const rows = [
  { slug: 'canada', country: 'CA', admin1: '', feature: 'country' as const, name: 'Canada', lat: null, lng: null, population: null, geonameId: 1 },
  { slug: 'canada-ontario', country: 'CA', admin1: '08', feature: 'region' as const, name: 'Ontario', lat: 50, lng: -85, population: null, geonameId: 2 },
  { slug: 'canada-ontario-toronto', country: 'CA', admin1: '08', feature: 'city' as const, name: 'Toronto', lat: 43.7, lng: -79.4, population: 2700000, geonameId: 3 },
  { slug: 'canada-ontario-the-annex', country: 'CA', admin1: '08', feature: 'neighbourhood' as const, name: 'The Annex', lat: 43.67, lng: -79.4, population: null, geonameId: 4 },
  { slug: 'france', country: 'FR', admin1: '', feature: 'country' as const, name: 'France', lat: null, lng: null, population: null, geonameId: 5 },
  { slug: 'france-ile-de-france', country: 'FR', admin1: 'A8', feature: 'region' as const, name: 'Ile-de-France', lat: 48.8, lng: 2.3, population: null, geonameId: 6 }
];
test('the core is Canada, its regions and places with facts; other countries keep only states and provinces, coming soon and not indexed', () => {
  const idx = placeIndex(rows);
  assert.deepEqual(idx.core.map((p) => p.slug).sort(), ['canada', 'canada-ontario', 'canada-ontario-toronto']);
  assert.equal(served(idx.bySlug.get('france-ile-de-france')!), false);
  assert.equal(placeLabel(idx.bySlug.get('canada-ontario-toronto')!), 'Toronto, Ontario');
  assert.equal(idx.nearby(idx.bySlug.get('canada-ontario-toronto')!, 3)[0]!.slug, 'canada-ontario-the-annex');
});
test('only the offer verb with a price in a core place, or a model use-case page, is indexable', () => {
  const idx = placeIndex(rows); const toronto = idx.bySlug.get('canada-ontario-toronto')!;
  const base = { model: 'm', storage: null, condition: null, use: null };
  const paris = idx.bySlug.get('france-ile-de-france')!; const annex = idx.bySlug.get('canada-ontario-the-annex')!;
  assert.equal(indexable({ ...base, verb: 'offer', place: toronto.slug }, true, toronto, idx), true);
  assert.equal(indexable({ ...base, verb: 'offer', place: toronto.slug }, false, toronto, idx), false);
  assert.equal(indexable({ ...base, verb: 'trade-in', place: toronto.slug }, true, toronto, idx), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: paris.slug }, true, paris, idx), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: annex.slug }, true, annex, idx), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: toronto.slug, use: 'students' }, true, toronto, idx), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: null, use: 'students' }, true, null, idx), true);
});
test('one page for "sell my X in city": the /sell address of a grid place goes to the /offer page, a place the grid does not hold keeps its own', () => {
  const idx = placeIndex(rows);
  assert.equal(sellTwin('/sell/iphone-13/toronto', idx), '/offer/iphone-13/in/canada-ontario-toronto');
  assert.equal(sellTwin('/sell/iphone-13/clarington', idx), null);
  assert.equal(sellTwin('/sell/iphone-13', idx), null); assert.equal(sellTwin('/sell-iphone/toronto', idx), null);
  assert.equal(sellTwin('/sell/iphone-13/toronto'), '/offer/iphone-13/in/canada-ontario-toronto', 'the committed place set holds it too');
});
test('counts are arithmetic and the sitemap address decodes', () => {
  const bases = ['/worth/a', '/worth/a/128gb/good', '/worth/b'];
  const c = coreCount(bases);
  assert.equal(coreUrl(bases, 0).startsWith('/offer/a/in/'), true);
  assert.equal(new Set(Array.from({ length: Math.min(c, 500) }, (_, i) => coreUrl(bases, i))).size, Math.min(c, 500));
  assert.ok(addressable(bases).total > c);
  assert.equal(casePaths(['a']).length, USE_CASES.length);
});
test('REQ-029 cap: even 1,500 models with 6 storages and 4 conditions stay under 5 billion addresses', () => {
  const bases = Array.from({ length: 1500 }, (_, i) => [`/worth/m${i}`, ...Array.from({ length: 24 }, (_, j) => `/worth/m${i}/${j}gb/good`)]).flat();
  const a = addressable(bases); assert.ok(a.places > 6_000 && a.places < 6_500, String(a.places)); assert.ok(a.total > 3_000_000_000 && a.total < 5_000_000_000, String(a.total)); console.log("TOTAL", a.total);
});
test('use-case copy has no long dashes and every case has three tips', () => {
  for (const u of USE_CASES) { assert.equal(u.tips.length, 3); assert.doesNotMatch(JSON.stringify(u), new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`)); }
});
