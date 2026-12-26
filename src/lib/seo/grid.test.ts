import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, pathOf, indexable, sellTwin, addressable, casePaths, USE_CASES } from './grid.ts';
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
test('only the use-case page of a model with a price is indexable; a model in a place repeats the next place (REQ-112)', () => {
  const base = { model: 'm', storage: null, condition: null, use: null, place: null };
  assert.equal(indexable({ ...base, verb: 'offer', use: 'students' }, true), true);
  assert.equal(indexable({ ...base, verb: 'offer', use: 'students' }, false), false);
  assert.equal(indexable({ ...base, verb: 'trade-in', use: 'students' }, true), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: 'canada-ontario-toronto' }, true), false);
  assert.equal(indexable({ ...base, verb: 'offer', place: 'canada-ontario-toronto', use: 'students' }, true), false);
});
test('one page for "sell my X in city": the /sell address of a grid place goes to the /offer page, a place the grid does not hold keeps its own', () => {
  const idx = placeIndex(rows);
  assert.equal(sellTwin('/sell/iphone-13/toronto', idx), '/offer/iphone-13/in/canada-ontario-toronto');
  assert.equal(sellTwin('/sell/iphone-13/clarington', idx), null);
  assert.equal(sellTwin('/sell/iphone-13', idx), null); assert.equal(sellTwin('/sell-iphone/toronto', idx), null);
  assert.equal(sellTwin('/sell/iphone-13/toronto'), '/offer/iphone-13/in/canada-ontario-toronto', 'the committed place set holds it too');
});
test('counts are arithmetic', () => {
  assert.ok(addressable(['/worth/a', '/worth/a/128gb/good', '/worth/b']).total > 100_000);
  assert.equal(casePaths(['a']).length, USE_CASES.length);
});
