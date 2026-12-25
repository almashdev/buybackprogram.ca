import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse, pathOf, stockFor, indexable, combos, localPlaces, coreCount, coreUrl, coreFiles, addressable, comboPath, type StockItem } from './buy.ts';
import { buyBoard, stockBars } from './buy-blocks.ts';
import { placeIndex } from './world.ts';

const items: StockItem[] = [
  { number: 'S1001', title: 'iPhone 13 128GB Blue', condition: 'good', storage: '128GB', price_cents: 45000 },
  { number: 'S1002', title: 'iPhone 13 Pro 256GB', condition: 'like-new', storage: '256GB', price_cents: 70000 },
  { number: 'S1003', title: 'Pixel 8', condition: 'fair', storage: null, price_cents: 30000 }
];
const models = new Map([['iphone-13', 'iPhone 13'], ['iphone-13-pro', 'iPhone 13 Pro'], ['pixel-8', 'Pixel 8'], ['galaxy-s24', 'Galaxy S24']]);
test('addresses parse into model, grade and place; bad ones are refused', () => {
  assert.deepEqual(parse(['iphone-13', 'good', 'in', 'canada-ontario-toronto']), { model: 'iphone-13', grade: 'good', place: 'canada-ontario-toronto' });
  assert.equal(pathOf(parse(['iphone-13'])!), '/buy/iphone-13');
  assert.equal(pathOf(parse(['iphone-13', 'in', 'canada'])!), '/buy/iphone-13/in/canada');
  for (const bad of [[], ['iphone-13', 'mint'], ['iphone-13', 'good', 'fair'], ['iphone-13', 'in'], ['Iphone 13'], ['a', 'good', 'in', 'x', 'y']]) assert.equal(parse(bad), null, bad.join('/'));
});
test('stock matches a whole model name: the iPhone 13 does not take the iPhone 13 Pro', () => {
  const names = [...models.values()];
  assert.deepEqual(stockFor('iPhone 13', items, null, names).map((i) => i.number), ['S1001']);
  assert.deepEqual(stockFor('iPhone 13 Pro', items, null, names).map((i) => i.number), ['S1002']);
  assert.deepEqual(stockFor('iPhone 13', items, 'fair', names), []);
  assert.deepEqual(stockFor('Galaxy S24', items, null, names), []);
});
test('an address is indexable only with stock, and a place only in the core', () => {
  const idx = placeIndex(); const core = idx.core.find((p) => p.kind === 'city')!; const outside = idx.all.find((p) => !idx.coreSlugs.has(p.slug))!;
  assert.equal(indexable({ model: 'm', grade: null, place: null }, true, null, false), true);
  assert.equal(indexable({ model: 'm', grade: null, place: null }, false, null, false), false);
  assert.equal(indexable({ model: 'm', grade: null, place: core.slug }, true, core, true), true);
  assert.equal(indexable({ model: 'm', grade: null, place: core.slug }, true, core, false), false);
  assert.equal(indexable({ model: 'm', grade: null, place: outside.slug }, true, outside, true), false);
});
test('sitemap addresses: only stocked models and grades, in every core place, decoded by number', () => {
  const cs = combos(models, items);
  assert.deepEqual(cs.map(comboPath), ['/buy/iphone-13', '/buy/iphone-13/good', '/buy/iphone-13-pro', '/buy/iphone-13-pro/like-new', '/buy/pixel-8', '/buy/pixel-8/fair']);
  const pl = localPlaces((s) => s.length % 2 === 0); assert.ok(pl.length > 10);
  assert.equal(coreCount(cs, pl), cs.length * pl.length); assert.equal(coreCount(cs, localPlaces(() => false)), 0);
  assert.equal(coreFiles(cs, pl), Math.ceil(coreCount(cs, pl) / 50_000));
  const seen = new Set(Array.from({ length: coreCount(cs, pl) }, (_, i) => coreUrl(cs, pl, i))); assert.equal(seen.size, coreCount(cs, pl));
  assert.ok(addressable(1512) > 1512 * 5 * 1000 && addressable(1512) < 5_000_000_000);
});
test('the stock card lists real prices and is hidden with no stock', () => {
  const f = { name: 'iPhone 13', stock: stockFor('iPhone 13', items), gradeLabel: (id: string) => id, conditions: [{ id: 'good', label: 'Good', summary: 'Light wear.', checklist: ['No cracks'] }], others: [] };
  const s = stockBars(f)!; assert.equal(s.chart!.bars[0]!.text, '$450'); assert.equal(stockBars({ ...f, stock: [] }), null);
  const b = buyBoard(f, null, []); assert.deepEqual(b.sections.map((x) => x.id), ['in-stock', 'grades', 'how', 'buyer-checklist']);
  const none = buyBoard({ ...f, stock: [], conditions: [...f.conditions, { id: 'broken', label: 'Broken', summary: 'Cracked.', checklist: [] }] }, null, []).sections;
  assert.deepEqual(none.map((x) => x.id), ['grades', 'how', 'buyer-checklist']); assert.deepEqual(none[0]!.table!.rows.map((r) => r[0]), ['Good'], 'with no stock the page still says what a grade means, never the broken one');
});
// Discretion (REQ-082): the buyers' pages never link or name the selling side, and no other page links to the buyers' tree.
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
test('the buyers tree names nothing of the selling side, and nothing else links to it', () => {
  const root = join(process.cwd(), 'src');
  const buyFiles = ['features/buy/BuyPage.tsx', 'lib/seo/buy.ts', 'lib/seo/buy-blocks.ts', 'app/buy/page.tsx', 'app/buy/[...slug]/page.tsx', 'features/mobile/modules/public-buy.ts'].map((f) => join(root, f));
  const sell = /['"`]\/(worth|offer|trade-in|cash-for|sell|business|devices|how-it-works|fr)\b|get an offer|sell my|sell your|we buy|buyback/i;
  for (const f of buyFiles) { const t = readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'); assert.equal(sell.test(t), false, `${f} names the selling side: ${sell.exec(t)?.[0]}`); }
  const ours = new Set([...buyFiles, join(root, 'lib/seo/buy.test.ts'), join(root, 'features/mobile/modules/public-doc.test.ts'), join(root, 'server/buy.ts'), join(root, 'app/sitemap-buy.xml/route.ts'), join(root, 'app/buy-sitemaps/[file]/route.ts'), join(root, 'app/robots.txt/route.ts')]);
  for (const f of walk(root)) { if (ours.has(f)) continue; const t = readFileSync(f, 'utf8'); assert.equal(/['"`]\/buy(['"`/?#]|-sitemaps)/.test(t), false, `${f} links to the buyers tree`); }
});
