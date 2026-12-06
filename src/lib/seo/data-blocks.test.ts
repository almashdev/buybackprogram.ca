import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sellBoard, offerBars, priceHistory, payout, transit, type BlockFacts } from './data-blocks.ts';

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
const f: BlockFacts = {
  name: 'iPhone 13',
  prices: [
    { storage: '128GB', condition: 'good', label: 'Good', price_cents: 30000, set_on: '2026-12-01' },
    { storage: '128GB', condition: 'like-new', label: 'Like new', price_cents: 36000, set_on: '2026-12-01' },
    { storage: '256GB', condition: 'good', label: 'Good', price_cents: 34000, set_on: '2026-12-01' }],
  one: null, updatedOn: 'December 1, 2026', history: { changes: 3, min_cents: 28000, max_cents: 38000 },
  conditions: [{ id: 'good', label: 'Good', summary: 'Light wear.', checklist: ['No cracks', 'Battery over 80%'] }, { id: 'like-new', label: 'Like new', summary: 'No marks.', checklist: ['Perfect screen'] }],
  site: { payout_methods_text: 'Interac e-Transfer', payout_time_text: 'within one business day', dropoff_enabled: false, dropoff_area_text: '', quote_valid_days: 7, bulk_min_devices: 10 },
  place: { name: 'Toronto', days_min: 2, days_max: 4, carrier_confirmed: true }
};
test('the offer card uses the storage priced in most conditions and shows our figures', () => {
  const s = offerBars(f)!; assert.deepEqual(s.chart!.bars.map((b) => b.label), ['Good', 'Like new']);
  assert.equal(offerBars({ ...f, one: { storage: '128GB', condition: 'good' } })!.chart!.bars.map((b) => b.text).join(), '$300,$360');
});
test('cards with no data are hidden: no history, no payout text, no place, no prices', () => {
  assert.equal(priceHistory({ ...f, history: { changes: 0, min_cents: null, max_cents: null } }), null);
  assert.equal(priceHistory({ ...f, history: null }), null);
  assert.equal(payout({ ...f, site: { ...f.site, payout_methods_text: '', payout_time_text: '' } }), null);
  assert.equal(transit({ ...f, place: null }), null);
  assert.equal(offerBars({ ...f, prices: [] }), null);
});
test('the sell board has the cards in order and every card carries real text', () => {
  const b = sellBoard(f, null, []);
  assert.deepEqual(b.sections.map((s) => s.id), ['offer-by-condition', 'price-history', 'condition-guide', 'payout', 'transit', 'before-you-send', 'fleet', 'scams']);
  for (const s of b.sections) assert.ok(s.paras[0]!.length > 10 && !DASH.test(JSON.stringify(s)), s.id);
  assert.ok(b.sources.length >= 1);
});
test('place cards stay hidden until the kit holds a dataset for the place', () => {
  const b = sellBoard(f, { slug: 'x', name: 'Nowhere', lat: null, lng: null, kind: 'city', parent: null }, []);
  assert.ok(!b.sections.some((s) => ['people', 'age', 'income', 'climate'].includes(s.id)));
});
