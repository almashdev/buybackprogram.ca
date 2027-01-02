import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, MONEY_ACTIONS, SPECIAL, buildParams, localTime, readDo } from './admin-shape.ts';
import type { StaffPageRow } from '../../staff-pages/model.ts';
import * as P from './admin-pages.ts';
import { BBI, investorHomePage, investorUpdatesPage, linkToken, sessionOf } from './admin-investor-shape.ts';
import type { AdminPage, Block } from './admin-shape.ts';

const keysIn = (b: Block[], out: string[] = []): string[] => { for (const x of b) { if (x.t === 'card') keysIn(x.blocks, out); else if (x.t === 'form' || x.t === 'btn') out.push(x.act.key); else if (x.t === 'rows') for (const r of x.rows) for (const a of r.acts ?? []) out.push(a.key); } return out; };
const known = (pg: AdminPage) => keysIn(pg.blocks).every((k) => k in ACTIONS || (SPECIAL as readonly string[]).includes(k));

test('buildParams: same conversions as the site forms', () => {
  const g = buildParams(ACTIONS.game_prize_save!, { id: 'x', cents: '$5.50', min_sale_cents: '100', weight: '3', junk: 'drop' });
  assert.deepEqual(g, { ok: true, p: { id: 'x', cents: 550, min_sale_cents: 10000, weight: '3' } });
  assert.deepEqual(buildParams(ACTIONS.carrier_days_set!, { province: 'ON', days_min: '2', days_max: 4, confirmed: true }), { ok: true, p: { province: 'ON', days_min: 2, days_max: 4, confirmed: true } });
  assert.equal(buildParams(ACTIONS.carrier_days_set!, { province: 'ON', days_min: '2.5' }).ok, false);
  assert.equal(buildParams(ACTIONS.game_prize_save!, { cents: 'abc' }).ok, false);
  assert.deepEqual(buildParams(ACTIONS.setting_set!, { key: 'k', value: true }), { ok: true, p: { key: 'k', value: true } });
  assert.deepEqual(buildParams(ACTIONS.setting_set!, { key: 'k', value: 12.5 }), { ok: true, p: { key: 'k', value: 12.5 } });
  assert.equal(buildParams(ACTIONS.setting_set!, { key: 'k', value: { a: 1 } }).ok, false);
});
test('buildParams: social post channels and time', () => {
  const r = buildParams(ACTIONS.social_save!, { body: 'Hi', channels: 'facebook,instagram', publish_at: '2026-12-01 9:05' });
  assert.deepEqual(r, { ok: true, p: { body: 'Hi', channels: ['facebook', 'instagram'], publish_at: '2026-12-01T09:05' } });
  assert.equal(buildParams(ACTIONS.social_save!, { channels: 'tiktok' }).ok, false);
  assert.equal(buildParams(ACTIONS.social_save!, { channels: 'facebook', publish_at: 'soon' }).ok, false);
  assert.equal(localTime('2026-12-01T14:30'), '2026-12-01T14:30');
  assert.equal(localTime('2026-12-01 25:00'), null);
});
test('readDo only names known actions and drops odd fields', () => {
  assert.equal(readDo({ action: 'drop_database' }).ok, false);
  assert.equal(readDo({}).ok, false);
  const r = readDo({ action: 'setting_set', values: { key: 'a', value: 1, 'bad key': 2, obj: { x: 1 } } });
  assert.deepEqual(r, { ok: true, key: 'setting_set', values: { key: 'a', value: 1 } });
  assert.equal(readDo({ action: 'heal_resolve', values: {} }).ok, true);
});
test('no action runs a payout or a refund', () => {
  for (const a of Object.values(ACTIONS)) assert.doesNotMatch(a.name, /payout|refund|release|deposit/);
});

const today: P.Today = { leads: { pool: 2, open: 3, unanswered: 1 }, leads_today: 1, leads_7d: 50, quotes_today: 2, quotes_7d: 20, quote_people_7d: 8, quote_requests_7d: 2, todos_open: 1, visitors_live: 0, checks_failing: 0, by_source: [{ source: 'search', leads: 3, won: 1 }],
  newest: [{ id: 'l1', created_at: '2026-12-01T15:00:00Z', kind: 'sell', status: 'new', name: 'Test Person', device: { model_name: 'iPhone 14', storage: '128GB' }, company: null, value_cents: 30000, intent_score: 40, intent_level: 'warm', owner_name: null, next_step: null, first_reply_at: null, first_reply_due_at: '2026-12-01T16:00:00Z' }] };
test('overview page: words, links and overdue badge', () => {
  const pg = P.overviewPage(today, [{ id: 's', name: 'Staff One', role: 'sales', active: true, last_sign_in_at: '2026-12-01T10:00:00Z' }], Date.parse('2026-12-02T00:00:00Z'));
  assert.equal(pg.title, 'Overview');
  const tiles = pg.blocks[0]!; assert.equal(tiles.t, 'tiles');
  assert.equal((tiles as { items: Array<{ v: string }> }).items[2]!.v, '25%');
  assert.match(JSON.stringify(pg), /reply overdue/);
  assert.match(JSON.stringify(pg), /\/staff\/leads\/l1/);
});
test('settings page groups, kinds and approve only for drafts', () => {
  const pg = P.settingsPage([{ key: 'a', value: true, label: 'A on', grp: 'site', is_public: true }, { key: 'b', value: 5, label: 'B n', grp: 'pricing', is_public: false }, { key: 'c', value: 'x', label: 'C t', grp: 'newgroup', is_public: false }],
    [{ code: 'terms', version: 2, title: 'Terms', status: 'draft' }, { code: 'privacy', version: 1, title: 'Privacy', status: 'approved' }], [{ template: 'staff_x', label: null, default: 'now', mine: null, locked: false }]);
  const s = JSON.stringify(pg);
  assert.match(s, /Site facts and promises/); assert.match(s, /Newgroup/); assert.match(s, /"kind":"bool"/); assert.match(s, /"kind":"number"/);
  assert.equal((s.match(/legal_approve/g) ?? []).length, 1);
  assert.ok(known(pg));
});
test('every page only names known actions', () => {
  const marketing: P.Marketing = { events: [{ id: 'e', slug: 's', title: 'T', starts_at: '2026-12-01T10:00:00Z', ends_at: '2026-12-01T12:00:00Z', town: 'Town', status: 'draft' }], videos: [{ id: 'v', title: 'V', seconds: 20, caption: '', cover_text: 'c', status: 'ready', error: null, script: [{ s: 1, text: 'hook' }], publish_at: null }], next_slot: null, scenes: [{ slug: 'desk', label: 'Desk' }], models: [{ slug: 'iphone-14', name: 'iPhone 14' }], photos: [{ id: 'p', label: 'P', source: 'ai', status: 'done', error: null }], imports: [], ads: [{ id: 'a', code: 'x', channel: 'google', kind: 'model', headline: 'H', daily_cents: 1000, status: 'paused', paused_reason: null, spend7: 0, leads7: 0 }], ads_rules: { cap: 5000, max_per_lead: 2000, rise_pct: 10 }, directories: [{ slug: 'd', name: 'Dir', url: 'https://example.test', kind: 'k', status: 'to_do', listing_url: null, note: null }], channels: [{ id: 'c', name: 'N', token: 't', format: 'json', active: true, pulls: 0, last_pull_at: null }], answers: { name: 'BuyBack Program' } };
  assert.ok(known(P.marketingPage(marketing, 'https://example.test')));
  const key: P.ApiKey = { id: 'k', label: 'L', tail: 'abcd', scope: 'write', who: 'Staff One', mine: true, client: null, created_at: '2026-12-01T00:00:00Z', expires_at: null, last_used_at: null, calls: 0, revoked_at: null };
  const api = P.apiPage({ rows: [key, { ...key, id: 'k2', revoked_at: '2026-12-02T00:00:00Z' }], enabled: true, per_minute: 60, phone_per_minute: 240 }, 'https://example.test');
  assert.ok(known(api)); assert.equal(keysIn(api.blocks).filter((k) => k === 'api_key_revoke').length, 1); assert.equal(keysIn(api.blocks).includes('api_key_create'), false, 'a key never makes a key');
  const heal = P.healingPage({ counts: { open: 0, escalated: 1, healed_7d: 0, healed_by_playbook_7d: 0, attempts_7d: 0 }, incidents: [{ id: 'i', number: 4, title: 'Bad', detail: null, status: 'escalated', money: true, last_seen: '2026-12-01T00:00:00Z', attempts: 1, healed_at: null, healed_by: null, escalation_reason: 'why', resolution_note: null, tried: [] }], playbooks: [], actions: [{ key: 'a', label: 'A' }], server: { reported_at: null, web_tag: null, web_health: null, disk_pct: null, cert_days: null }, note: 'n' });
  assert.ok(known(heal)); assert.equal(keysIn(heal.blocks).includes('heal_save_fix'), false, 'a money incident never offers Save as fix');
  const inv = P.investorsAdminPage({ library: { kinds: [{ key: 'plan', label: 'Plan', items: [{ id: 'd', title: 'Doc', version: 1, file_kind: 'link', updated_on: '2026-11-24' }] }] }, investors: [{ id: 'i', name: 'Inv One', email: 'inv@example.test', status: 'active', note: null, last_seen_at: null }] });
  assert.ok(known(inv)); assert.match(JSON.stringify(inv), /Version 1, updated November 24, 2026/);
  const aca = P.academyPage({ settings: { pass_bps: 8000, gate: false }, paths: [], progress: [], sections: [{ slug: 'intro', title: 'Intro', blurb: '', edited: true, lessons: [{ id: 'l', sort: 0, title: 'L', scenesText: 'cap' }], questions: [{ id: 'q', sort: 0, prompt: 'P', options: ['a', 'b'], answer: 1, explain: '' }] }] });
  assert.ok(known(aca)); assert.match(JSON.stringify(aca), /"value":"2"/);
});
test('copy has no long dashes', () => {
  const src = [P.overviewPage(today, []), P.usagePage({ rows: [] }), P.kpisPage({ targets: [], people: [] })];
  for (const pg of src) assert.doesNotMatch(JSON.stringify(pg), /[\u2013\u2014]/);
});
test('investor session and link tokens', () => {
  const t = 'A'.repeat(43);
  assert.equal(sessionOf(`bbi_${t}`), t); assert.equal(sessionOf('bbk_' + t), null); assert.equal(sessionOf(undefined), null); assert.ok(BBI.test(`bbi_${t}`));
  assert.equal(linkToken(`https://buybackprogram.ca/investor/in/${t}`), t); assert.equal(linkToken(t), t); assert.equal(linkToken('nope'), null);
});
test('investor pages hide archived documents and say the site words', () => {
  const lib = { kinds: [{ key: 'k', label: 'Plan', items: [{ id: 'a', title: 'Shown', version: 2, file_kind: 'pdf' as const, updated_on: '2026-11-24', size_bytes: 2048 }, { id: 'b', title: 'Hidden', version: 1, file_kind: 'pdf' as const, updated_on: '2026-11-24', archived: true }] }] };
  const me = { id: 'i', name: 'Inv One', email: 'inv@example.test', unread: 1, notices: [{ item: 'a', version: 2, title: 'Shown', at: '2026-11-24', read: false }] };
  const home = JSON.stringify(investorHomePage('BuyBack Program', me, lib, []));
  assert.match(home, /Hello Inv/); assert.match(home, /Version 2, updated November 24, 2026, 2 KB/); assert.doesNotMatch(home, /Hidden/); assert.match(home, /The first release notes appear here as they are written\./);
  assert.match(JSON.stringify(investorUpdatesPage('BuyBack Program', me, [])), /New: Shown, version 2/);
});
test('partner pay and campaign send are money actions: only on their own list', () => {
  for (const k of ['partner_pay', 'campaign_send']) { assert.equal(k in ACTIONS, false, k); assert.equal(readDo({ action: k }).ok, false, k); assert.equal(readDo({ action: k, values: { id: 'x' } }, true).ok, true, k); }
  assert.equal(readDo({ action: 'setting_set' }, true).ok, false);
  assert.equal(readDo({ action: 'constructor' }, true).ok, false);
  assert.deepEqual(buildParams(MONEY_ACTIONS.partner_pay!, { id: 'p', reference: 'R1', junk: 1 }), { ok: true, p: { id: 'p', reference: 'R1' } });
  const growth = JSON.stringify(P.growthPage({ g: { prizes: [], stats: { plays_30d: 0, claims_30d: 0, codes_used: 0, bonus_paid_cents: 0 } }, partners: [{ id: 'p1', name: 'A', slug: 'a', contact_email: null, commission_cents: 100, active: true, token: 't', leads: 0, sales_paid: 0, owed_cents: 500, to_pay_cents: 500, paid_cents: 0 }],
    c: { rows: [{ id: 'c1', subject: 'S', audience: 'all', status: 'draft', created_at: '', sent_at: null, queued: 0, sent: 0 }], reach: {}, per_day: 100 }, ai: { today: [], days: [], cap_cents: 0, enabled: false }, social: { rows: [], per_day: 1, on: false },
    plan: { month: '2027-03-01', months: ['2027-03-01'], counts: { draft: 2 }, formats: { photo: 2 }, rows: [{ id: 'a1', channel: 'facebook', day: '2027-03-01', time: '18:00', pillar: 'How selling works', format: 'photo', caption: 'Selling a phone with us is quick.', path: null, status: 'draft', by: null, posted_url: null }, { id: 'a2', channel: 'facebook', day: '2027-03-04', time: '18:00', pillar: 'Business fleets', format: 'photo', caption: 'Upgrading your company phones?', path: null, status: 'approved', by: 'Pat', posted_url: null }] },
    greetings: { block: 'address', people: 0, rows: [], settings: { enabled: true, discount_bps: 500, max_discount_cents: 5000, valid_days: 14, points: 0 } } }, 'https://example.test'));
  assert.match(growth, /"key":"social_decide","label":"Approve","hidden":\{"id":"a1","do":"approve"\}/);
  assert.match(growth, /"key":"social_decide","label":"Mark as posted","hidden":\{"id":"a2","do":"posted"\}/);
  assert.doesNotMatch(growth, /"hidden":\{"id":"a2","do":"approve"\}/);
  assert.match(growth, /"key":"partner_pay","label":"Mark \$5.00 paid","money":true/);
  assert.match(growth, /"key":"campaign_send","label":"Send","money":true/);
});
test('investor documents: a PDF can be added from the phone and every version opens', () => {
  const inv = JSON.stringify(P.investorsAdminPage({ library: { kinds: [{ key: 'plan', label: 'Plan', items: [
    { id: 'd1', title: 'Deck PDF', version: 2, file_kind: 'pdf', updated_on: '2026-11-24', history: [{ id: 'v2', version: 2, created_at: '2026-11-24T00:00:00Z', uploaded_by: 'Pat', note: 'New numbers' }, { id: 'v1', version: 1, created_at: '2026-10-01T00:00:00Z', uploaded_by: null, note: null }] },
    { id: 'd2', title: 'Deck link', version: 1, file_kind: 'link', updated_on: '2026-11-24', history: [{ id: 'v3', version: 1, created_at: '2026-11-24T00:00:00Z', uploaded_by: null, note: null }] }] }] }, investors: [] }));
  assert.match(inv, /"doc":\{"item":"v2","kind":"pdf"\}/); assert.match(inv, /"doc":\{"item":"v1","kind":"pdf"\}/); assert.match(inv, /"doc":\{"item":"v3","kind":"link"\}/);
  assert.match(inv, /"label":"Add version 3","hidden":\{"item":"d1"\},"done":"Saved\.","fields":\[\{"name":"file","label":"Choose the new PDF","kind":"pdf"\}/);
  assert.match(inv, /"label":"Add version 2","hidden":\{"item":"d2"\}[^]*"name":"link_url"/);
  assert.match(inv, /"name":"file","label":"Choose a PDF","kind":"pdf"/);
  assert.doesNotMatch(inv, /[\u2013\u2014]/);
});
test('market prices: a row shows both prices and pin, the sample form is a known action', () => {
  const row = { model: 'iPhone 16', slug: 'iphone-16', storage: '128GB', condition: 'good', median_cents: 64000, p25_cents: 60000, p75_cents: 68000, samples: 9, sources: { ebay: 6, kijiji: 3 }, offer_cents: 38500, listing_cents: 57500, enough: true, updated_at: '2026-12-19T10:20:00Z', price_cents: 40000, pinned: false };
  const pg = P.marketPricesPage([row, { ...row, storage: '256GB', price_cents: null, enough: false }], [['iphone-16', 'iPhone 16']]);
  assert.ok(known(pg));
  const j = JSON.stringify(pg);
  assert.match(j, /Samples 9 \(eBay 6, Kijiji 3\)/); assert.match(j, /Offer \$385, listing \$575/); assert.match(j, /"key":"market_pin","label":"Pin","hidden":\{"model":"iphone-16","storage":"128GB","condition":"good","pinned":true\}/);
  assert.match(j, /"text":"Few samples","tone":"warn"/); assert.match(j, /In the table: not set/);
  assert.equal((j.match(/"key":"market_pin"/g) ?? []).length, 1, 'a row with no table price has no pin button');
  assert.deepEqual(buildParams(ACTIONS.market_sample_add!, { model: 'iphone-16', storage: '128GB', condition: 'good', price_cents: '640', source: 'manual_marketplace' }), { ok: true, p: { model: 'iphone-16', storage: '128GB', condition: 'good', price_cents: 64000, source: 'manual_marketplace' } });
  assert.doesNotMatch(j, /[\u2013\u2014]/);
});
test('reply channels: a row a channel with the kit words, a late one warns', () => {
  const row = { channel: 'chat', label: 'Live chat', on: true, connected: true, missing: null, window_minutes: 10, last_in: '2026-12-19T06:00:00Z', last_reply: null, code_7d: 0, assistant_7d: 1, person_7d: 2, unanswered: 1 };
  const pg = P.replyChannelsPage([row], new Date('2026-12-19T06:30:00Z'));
  assert.ok(known(pg));
  assert.match(JSON.stringify(pg), /"text":"Waiting too long","tone":"warn"/); assert.match(JSON.stringify(pg), /Last message in 30 min ago, last reply never/);
  assert.doesNotMatch(JSON.stringify(pg), /[\u2013\u2014]/);
});

test('staff pages: each person has only the actions that fit their page and plan', () => {
  const row = (o: Partial<StaffPageRow>): StaffPageRow => ({ id: 'a', name: 'Test Person', may: true, handle: 'test-person', live: true, taken_down: false, reason: null, items: 2, domain: null, domain_live: null, plan: 'free', leads: 1, last_day: null, granted: false, note: null, ...o });
  const of = (o: Partial<StaffPageRow>) => { const pg = P.staffPagesPage({ settings: { plans: [{ key: 'free', limits: { items: 10 } }], page: { on: true, ref_days: 30, reserved: ['admin'], blocked_words: [] } }, rows: [row(o)] }); assert.ok(known(pg)); const c = pg.blocks[0]!, list = c.t === 'card' ? c.blocks[0] : undefined, r = list?.t === 'rows' ? list.rows[0] : undefined; return [r!.badge!.text, ...(r!.acts ?? []).map((x) => x.label)]; };
  assert.deepEqual(of({}), ['live', 'Take the page down', 'Include Pro at no charge']);
  assert.deepEqual(of({ taken_down: true, live: false, granted: true, plan: 'pro' }), ['taken down', 'Allow the page again', 'End the included Pro']);
  assert.deepEqual(of({ handle: null, live: null }), ['no page yet', 'Include Pro at no charge']);
  assert.deepEqual(of({ may: false, live: false }), ['hidden: not in Sales now', 'Take the page down']);
});
