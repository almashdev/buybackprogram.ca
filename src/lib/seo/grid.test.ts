import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridParts, moved, parse, pathOf, sellTwin, words, USE_CASES, type Lists } from './grid.ts';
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
test('every place has a page: Canada first and largest first; other countries keep only states and provinces, coming soon', () => {
  const idx = placeIndex(rows), at = (slug: string) => idx.all.findIndex((p) => p.slug === slug);
  assert.equal(idx.all.length, 6);
  assert.ok(at('canada-ontario-toronto') < at('canada-ontario-the-annex') && at('canada-ontario-the-annex') < at('france'));
  assert.equal(served(idx.bySlug.get('france-ile-de-france')!), false);
  assert.equal(placeLabel(idx.bySlug.get('canada-ontario-toronto')!), 'Toronto, Ontario');
  assert.equal(idx.nearby(idx.bySlug.get('canada-ontario-toronto')!, 3)[0]!.slug, 'canada-ontario-the-annex');
});
test('trade-in and cash-for are other words for the offer page and move to it', () => {
  assert.equal(moved(parse('trade-in', ['m', '128gb', 'good', 'for', 'students', 'in', 'canada'])!), '/offer/m/128gb/good/for/students/in/canada');
  assert.equal(moved(parse('cash-for', ['m', 'in', 'canada'])!), '/offer/m/in/canada'); assert.equal(moved(parse('offer', ['m', 'in', 'canada'])!), null);
});
test('one page for "sell my X in city": the /sell address of a grid place goes to the /offer page, a place the grid does not hold keeps its own', () => {
  const idx = placeIndex(rows);
  assert.equal(sellTwin('/sell/iphone-13/toronto', idx), '/offer/iphone-13/in/canada-ontario-toronto');
  assert.equal(sellTwin('/sell/iphone-13/clarington', idx), null);
  assert.equal(sellTwin('/sell/iphone-13', idx), null); assert.equal(sellTwin('/sell-iphone/toronto', idx), null);
  assert.equal(sellTwin('/sell/iphone-13/toronto'), '/offer/iphone-13/in/canada-ontario-toronto', 'the committed place set holds it too');
});
const lists = (models: number, specs: string[]): Lists => ({ models: Array.from({ length: models }, (_, i) => ({ slug: `m${i}`, specs })), places: ['toronto', 'clarington'], sell: ['toronto', 'clarington'], business: ['toronto'], types: ['iphone', 'ipad'], industries: ['sell-ipad/schools'] });
test('every page stands in the sitemaps once, and none of them moves', () => {
  const idx = placeIndex(rows), parts = gridParts(lists(3, ['128gb/good', '128gb/fair']), idx), all = parts.flatMap((p) => Array.from({ length: p.count }, (_, i) => p.url(i)!));
  assert.equal(new Set(all).size, all.length);
  for (const u of all) { const [verb, ...rest] = u.slice(1).split('/'); if (verb === 'offer') { const a = parse(verb!, rest); assert.ok(a && pathOf(a) === u && !moved(a), u); } assert.equal(sellTwin(u, idx), null, u); }
  assert.equal(all.filter((u) => u.startsWith('/offer/')).length, 9 * (6 + 6 * USE_CASES.length + USE_CASES.length));
  assert.ok(all.includes('/sell/m0/clarington') && !all.includes('/sell/m0/toronto'));
});
test('REQ-029 cap: 1,500 models with 6 storages and 4 conditions stay under 5 billion pages', () => {
  const total = gridParts(lists(1500, Array.from({ length: 24 }, (_, j) => `${j}gb/good`))).reduce((n, p) => n + p.count, 0);
  assert.ok(total > 1_000_000_000 && total < 5_000_000_000, String(total));
});
// Longer than 60 only where no wording fits and the title holds the whole name of the place: two places never share one (kit 0.98.1).
test('every page has a title of its own, 20 to 60 characters, also for the longest names', () => {
  const idx = placeIndex(), at = new Map<string, number>(); for (const p of idx.all) at.set(p.names[0]!, (at.get(p.names[0]!) ?? 0) + 1);
  assert.deepEqual([...at].filter(([, n]) => n > 1), [], 'no two places share a name');
  const names = ['iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max', 'Samsung Galaxy S25 Ultra', 'Samsung Galaxy S25', 'Google Pixel 10 Pro XL', 'MacBook Pro 14" (M5 Pro or Max)', 'MacBook Pro 14" (M5)', 'iPad Pro 13" (M5)'];
  const long = [...idx.all].sort((a, b) => b.names.at(-1)!.length - a.names.at(-1)!.length);
  for (const place of [null, ...long.slice(0, 40), ...idx.all.slice(0, 40)]) {
    const seen = new Map<string, string>();
    for (const n of names) for (const [st, c] of [[null, null], ['128gb', 'good'], ['1tb', 'like-new'], ['1tb', 'broken']] as const) for (const use of [null, ...USE_CASES.map((u) => u.slug)]) {
      if (!place && !use) continue;
      const t = words({ verb: 'offer', model: 'm', storage: st, condition: c, use, place: place?.slug ?? null }, n, place).title, me = `${n} ${st} ${c} ${use}`;
      assert.ok(t.length >= 20 && (t.length <= 60 || !!place?.names.some((x) => t.includes(x))), `${t.length} ${t}`); assert.equal(seen.get(t), undefined, `${t}: ${me}`); seen.set(t, me);
    }
  }
});
test('use-case copy has no long dashes and every case has three tips', () => {
  for (const u of USE_CASES) { assert.equal(u.tips.length, 3); assert.doesNotMatch(JSON.stringify(u), new RegExp(`[${String.fromCharCode(8211)}${String.fromCharCode(8212)}]`)); }
});
