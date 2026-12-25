import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Plan, PlanData } from '@almash/kit/plans/model';
import { pageDraft, planCards } from './staff-page-shape.ts';

const plan = (key: string, cents: number, features: string[], items: number | null): Plan => ({ key, family: 'page', name: key === 'pro' ? 'Pro' : 'Free', blurb: '', price_cents: cents, period: 'month', active: true, features, limits: { items } });
const d: PlanData = { on: false, currency: 'cad', grace_days: 7, plans: [plan('free', 0, [], 10), plan('pro', 1500, ['own_domain', 'no_badge'], null)], current: 'free', subscription: null, card: null, receipts: [] };
test('the plans show what each one has, and no way to buy', () => {
  const v = planCards(d);
  assert.match(v.note, /not for sale/);
  const on = planCards({ ...d, current: 'pro', subscription: { plan: 'pro', status: 'active', source: 'granted', price_cents: 0, period: 'month', period_end: '2027-02-01T05:00:00.000Z', cancel_at_period_end: false, grace_until: null, paying: false, live: true } });
  assert.match(on.note, /January 31, 2027/);
  assert.deepEqual(v.cards.map((c) => [c.name, c.price, c.mine, c.lines.filter((l) => l.has).length]), [['Free', '$0 a month', true, 3], ['Pro', '$15 a month', false, 5]]);
});
test('a save keeps only text and a list of ids', () => {
  assert.deepEqual(pageDraft({ name: 'Jo', handle: 5, items: ['type:iphone', 3], bio: 'x'.repeat(9000) }), { name: 'Jo', handle: '', headline: '', bio: 'x'.repeat(4000), items: ['type:iphone'] });
});
