import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookOf, textProblem } from '@almash/kit/glance';
import { GLANCE_MIN_APP, glanceView, LOOK, PHRASES, readGlanceCard, readGlancePhone, vocabOf, type GlanceFacts, type SellerSale, type Waiting } from './glance-view.ts';
import { brand } from '../../../apps/buyback-native/src/brand.ts';

const NOW = Date.parse('2026-06-10T13:00:00Z'); // 9:00 a.m. in Toronto
const ID = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', ID2 = '1b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c12', PHOTO = '2b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c13';
// the kinds of names the catalogue holds (0112 app.glance_items gives every one)
const MODELS = ['iPhone 13', 'iPhone SE (3rd Gen)', 'iPad Pro 12.9" M2', 'iPad 11th Gen (A16)', 'MacBook Pro 14" M5 Pro or Max', 'Samsung Galaxy S24+', 'Samsung Galaxy Z Fold 8 Ultra', 'Motorola Razr Ultra (2025)', 'Nothing Phone (4a) Pro', 'Sony Xperia 1 VI', 'Google Pixel 11 Pro Fold', 'Other'];
const sale = (o: Partial<SellerSale> = {}): SellerSale => ({ id: ID, n: 1, item: 'iPhone 13', photo: null, status: 'accepted', dropoff_at: null, answer_by: null, needs: [], ...o });
const view = (f: GlanceFacts, now = NOW) => { const r = glanceView(f, MODELS, now); assert.deepEqual(r.refused, []); return r.view; };
const seller = (...sales: SellerSale[]) => view({ kind: 'seller', sales });

test('seller: the drop-off day counts down on the widget and the card, with the photo of the model on the widget', () => {
  const v = seller(sale({ status: 'dropoff_booked', dropoff_at: '2026-06-10T19:00:00Z', photo: PHOTO, needs: ['payout'] }));
  assert.deepEqual(v.board?.lead, { value: '3:00 p.m.', label: 'Drop-off, iPhone 13', icon: 'calendar', tone: 'brand', until: '2026-06-10T19:00:00Z', path: `/account/sales/${ID}`, pic: `/shop-photo/${PHOTO}?w=256` });
  assert.deepEqual(v.board?.rows.map((r) => [r.title, r.note, r.path]), [['Your payout', 'Choose how we pay you', '/account/profile']]);
  assert.deepEqual(v.live, [{ kind: 'sale', id: ID, icon: 'calendar', title: 'Drop-off, iPhone 13', step: 'Booked for 3:00 p.m.', short: 'Drop-off', startsAt: null, endsAt: '2026-06-10T19:00:00Z', staleAt: null, path: `/account/sales/${ID}` }]);
  assert.equal(seller(sale({ status: 'dropoff_booked', dropoff_at: '2026-06-12T19:00:00Z' })).board?.lead.value, 'Fri, Jun 12');
  // no photo of the model on the site: no picture, the icon stays
  assert.equal('pic' in seller(sale({ status: 'dropoff_booked', dropoff_at: '2026-06-12T19:00:00Z' })).board!.lead, false);
});
test('seller: one card for the sale through the device check until it is paid, returned or cancelled', () => {
  const card = (o: Partial<SellerSale>) => seller(sale(o)).live.map((l) => [`${l.kind}:${l.id}`, l.title, l.step]);
  assert.deepEqual(card({ status: 'received' }), [[`sale:${ID}`, 'Device check under way', 'iPhone 13']]);
  assert.deepEqual(card({ status: 'final_offer_sent', answer_by: '2026-06-17T13:00:00Z' }), [[`sale:${ID}`, 'Your final offer is ready', 'Answer by Wed, Jun 17']]);
  for (const status of ['inspected', 'final_offer_accepted']) assert.deepEqual(card({ status }), [[`sale:${ID}`, 'Your payout is next', 'iPhone 13']]);
  assert.deepEqual(card({ status: 'return_due' }), [[`sale:${ID}`, 'On its way back to you', 'iPhone 13']]);
  for (const status of ['requested', 'offered', 'accepted', 'label_sent']) assert.deepEqual(card({ status }), []);
  assert.deepEqual(seller(), { at: new Date(NOW).toISOString(), board: null, more: [], live: [] });
  assert.deepEqual(view({ kind: 'nobody' }).live, []);
});
test('seller: what needs them, the most pressing first, the payout and the ID once', () => {
  const v = seller(sale({ status: 'offered', answer_by: '2026-06-12T13:00:00Z', needs: ['offer'] }), sale({ id: ID2, item: 'Samsung Galaxy S24+', status: 'label_sent', needs: ['sign', 'ship', 'payout', 'id'] }), sale({ id: PHOTO, status: 'received', needs: ['payout', 'id'] }));
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label], ['Offer ready', 'iPhone 13, by Fri, Jun 12']);
  assert.deepEqual(v.board?.rows.map((r) => [r.title, r.note]), [['Samsung Galaxy S24+', 'Sign the bill of sale'], ['Samsung Galaxy S24+', 'Ship it with our label'], ['Your payout', 'Choose how we pay you']]);
  assert.deepEqual(seller(sale({ status: 'requested', n: 12, item: null })).board?.lead, { value: 'Offer coming', label: '12 devices', icon: 'clock', tone: 'brand', until: null, path: `/account/sales/${ID}` });
  // a second sale with nothing to do is a quiet row
  assert.deepEqual(seller(sale({ status: 'offered', needs: ['offer'] }), sale({ id: ID2, status: 'received' })).board?.rows.map((r) => [r.note, r.tone]), [['Checking', 'quiet']]);
});
test('staff: the count, the next drop-off, then the first things that wait; every kind opens its page; no card', () => {
  const thing = { n: 1, item: 'iPhone 13', photo: PHOTO };
  const f = (what: Waiting['what'][], waiting = what.length): GlanceFacts => ({ kind: 'staff', role: 'admin', waiting, late: 0, groups: {}, first: what.map((w) => ({ what: w, id: ID, ...thing })), next: [{ id: ID2, at: '2026-06-10T19:00:00Z', ...thing }] });
  const v = view(f(['lead', 'check', 'approve'], 14));
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label, v.live], ['14', 'waiting for you', []]);
  assert.deepEqual(v.board?.rows.map((r) => [r.title, r.note, r.time, r.path, r.pic]), [['iPhone 13', 'Drop-off', '3:00 p.m.', `/staff/sales/${ID2}`, `/shop-photo/${PHOTO}?w=256`], ['iPhone 13', 'New lead', '', `/staff/leads/${ID}`, `/shop-photo/${PHOTO}?w=256`], ['iPhone 13', 'Check the device', '', `/staff/sales/${ID}`, `/shop-photo/${PHOTO}?w=256`]]);
  const all: Waiting['what'][] = ['lead', 'chat', 'price', 'check', 'return', 'arrange', 'payout', 'approve', 'id'];
  for (const w of all) assert.equal(view({ ...(f([w]) as Extract<GlanceFacts, { kind: 'staff' }>), next: [] }).board?.rows.length, 1, w);
  assert.equal(view(f(['id'], 1)).board?.lead.label, 'waits for you');
  assert.deepEqual([view(f([])).board?.lead.label, view(f([])).board?.lead.tone], ['Nothing is waiting', 'good']);
});
test('staff: each role picks among its own boards, all of them always there, with what is late in the corner', () => {
  const lead = { what: 'lead' as const, id: ID, n: 1, item: 'iPhone 13', photo: null }, drop = (id: string, at: string) => ({ id, at, n: 1, item: 'iPhone 13', photo: null });
  const f = (role: string, o: object = {}) => view({ kind: 'staff', role, waiting: 0, late: 0, first: [], groups: {}, next: [], ...o });
  const names = (role: string) => f(role).more?.map((m) => m.name);
  assert.deepEqual(names('admin'), ['Leads and chats', 'Offers to send', 'Devices to handle', 'Payouts', 'ID checks', 'Drop-offs']);
  assert.deepEqual([names('sales'), names('intake'), names('finance')], [['Leads and chats', 'Offers to send', 'Drop-offs'], ['Devices to handle', 'Drop-offs'], ['Payouts', 'ID checks', 'Drop-offs']]);
  const v = f('sales', { waiting: 5, late: 2, first: [lead], groups: { reply: { n: 4, late: 2, first: [lead] } }, next: [drop(ID, '2026-06-10T19:00:00Z'), drop(ID2, '2026-06-12T19:00:00Z')] });
  assert.deepEqual([v.board?.chip, v.more?.[0]?.board.chip, v.more?.[1]?.board.chip], [{ text: '2 late', tone: 'bad' }, { text: '2 late', tone: 'bad' }, undefined]);
  assert.deepEqual([v.more?.[0]?.board.lead.value, v.more?.[0]?.board.path, v.more?.[0]?.board.rows.map((r) => r.note)], ['4', '/staff/leads', ['New lead']]);
  assert.deepEqual([v.more?.[1]?.board.lead.value, v.more?.[1]?.board.lead.label], ['0', 'Nothing is waiting']);
  assert.deepEqual([v.more?.[2]?.board.lead.value, v.more?.[2]?.board.lead.label, v.more?.[2]?.board.rows.map((r) => r.time)], ['3:00 p.m.', 'iPhone 13', ['Fri, Jun 12']]);
  assert.equal(f('intake').more?.at(-1)?.board.lead.label, 'No drop-off booked');
  assert.equal(f('intake').board?.chip, undefined);
});
test('seller: "Last day" when an offer ends within a day, no choices', () => {
  const chip = (answer_by: string) => seller(sale({ status: 'offered', answer_by, needs: ['offer'] })).board?.chip?.text;
  assert.deepEqual([chip('2026-06-11T12:00:00Z'), chip('2026-06-12T13:00:00Z'), chip('2026-06-10T12:00:00Z')], ['Last day', undefined, undefined]);
  assert.deepEqual(seller(sale()).more, []);
});
test('every model fits in every place it can stand', () => {
  for (const item of MODELS) for (const o of [{ status: 'dropoff_booked', dropoff_at: '2026-06-16T19:00:00Z' }, { status: 'offered', answer_by: '2026-06-16T19:00:00Z', needs: ['offer'] }, { status: 'final_offer_sent', answer_by: '2026-06-16T19:00:00Z', needs: ['final_offer'] }] as Array<Partial<SellerSale>>) {
    const b = seller(sale({ item, ...o })).board!; assert.ok(b && b.lead.label.length <= 40, item);
  }
});
test('a name, an amount, a code or odd data never reaches a Lock Screen', () => {
  for (const item of ['Avery Example', 'iPhone 13 for $420', 'BB-7K3M9Q', '12 Example Street', '+1 416 555 0123']) {
    const s = JSON.stringify([seller(sale({ item, status: 'received' })), seller(sale({ item, status: 'dropoff_booked', dropoff_at: '2026-06-10T19:00:00Z' })), view({ kind: 'staff', role: 'admin', waiting: 1, late: 0, first: [{ what: 'lead', id: ID, n: 1, item, photo: null }], groups: { reply: { n: 1, late: 0, first: [{ what: 'lead', id: ID, n: 1, item, photo: null }] } }, next: [{ id: ID, at: '2026-06-10T19:00:00Z', n: 1, item, photo: null }] })]);
    assert.ok(!s.includes(item), item); assert.ok(s.includes('Your device'));
  }
  // a model named like an address in the catalogue is not used, and the row stays
  assert.deepEqual(vocabOf(['12 Example Street', 'iPhone 13', 'x'.repeat(41)]).items, ['iPhone 13']);
  const r = glanceView({ kind: 'seller', sales: [sale({ photo: '../staff' as string, status: 'received' })] }, MODELS, NOW);
  assert.ok(r.refused.length > 0 && !JSON.stringify(r.view).includes('..'));
});
test('every phrase fits, the colours and the version are the app\'s', () => {
  const v = vocabOf(MODELS);
  for (const p of Object.values(PHRASES)) assert.equal(textProblem(p.replace('{n}', '3').replace('{time}', '9:30 a.m.').replace('{item}', 'iPhone 13'), v, 60), null, p);
  assert.deepEqual(LOOK, lookOf(brand, 'buyback', 'iphone'));
  const app = JSON.parse(readFileSync('apps/buyback-native/app.json', 'utf8')) as { expo: { version: string; scheme: string } };
  assert.deepEqual([app.expo.version, app.expo.scheme], [GLANCE_MIN_APP, LOOK.scheme]);
});
test('reads only what a phone may say', () => {
  const token = 'a'.repeat(40);
  assert.deepEqual(readGlancePhone({ token, platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false, who: 'staff:1', session: 'x' }), { token, platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false });
  assert.deepEqual(readGlancePhone({ token: 'short', app: 'x', start: 'zz' }), { token: null, platform: 'ios', app: null, start: null, draws: true });
  assert.deepEqual(readGlanceCard({ token, over: 'swiped', kind: 'staff' }), { token, over: 'swiped' });
  assert.deepEqual(readGlanceCard({ token, key: `sale:${ID}`, activity: 'x' }), { token, key: `sale:${ID}`, activity: 'x', live: null });
  assert.equal(readGlanceCard({ token, key: 'no', activity: 'x' }), null);
});
