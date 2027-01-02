import { test } from 'node:test';
import assert from 'node:assert/strict';
import { code39, grouped, shapeHome, shapePartner, shapeProfile, shapeRequest, shapeRewards, shapeSale, shapeSlip, shapeUpdates, type SaleIn } from './seller-shape.ts';

const sale = (o: Partial<SaleIn> = {}): SaleIn => ({
  id: '00000000-0000-0000-0000-000000000001', code: 'BB-TEST01', token: 'a'.repeat(40), status: 'offered', kind: 'single', title: 'Test Phone 128GB', quantity: 1, offer_cents: 25000, bonus_cents: 0, final_cents: null, route: null,
  offered_at: '2026-01-02T15:00:00Z', expires_at: '2026-01-09T15:00:00Z', expired: false, accepted_at: null, carrier: null, tracking: null, dropoff_at: null, dropoff_address: null, received_at: null,
  final_offer_reason: null, return_reason: null, return_tracking: null, first_name: 'Sam', email: 'sam@example.com', signed: null, identity: 'none', identity_reason: null, id_required: true, payout: null,
  methods: [{ id: 'etransfer', label: 'e-Transfer', detail_label: 'Email address' }], payout_time: 'within a day', return_days: 7, bill_text: 'The bill.', devices: [{ n: 1, model_name: 'Test Phone', storage: '128GB', quoted: 'Good', graded: null, unit_cents: 25000, final_unit_cents: null, note: null, lock_state: 'off' }],
  photos: [], messages: [], ...o
});
const ctx = { dropoff: false, tip: null, account: true, qr: () => ['1'], origin: 'https://example.test' };

test('an offer waiting shows the accept form with the site words', () => {
  const v = shapeSale(sale(), ctx);
  assert.equal(v.heading, 'Sam, your offer is ready');
  assert.equal(v.accept?.amount, '$250');
  assert.equal(v.accept?.heading, 'Accept and sign');
  assert.equal(v.accept?.button, 'Accept $250 and sign');
  assert.equal(v.accept?.declares.length, 4);
  assert.equal(v.accept?.can_decline, true);
  assert.equal(v.accept?.methods[0]?.label, 'E-Transfer');
  assert.match(v.accept!.detail, /Held until January 9, 2026\./);
  assert.equal(v.steps?.[0]?.now, true);
});
test('a signed sale has no accept form and shows what happens next', () => {
  const v = shapeSale(sale({ status: 'label_sent', signed: { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) }, carrier: 'TestCarrier', tracking: 'TRK1' }), ctx);
  assert.equal(v.accept, null);
  assert.equal(v.now.title, 'Your prepaid label is ready');
  assert.ok(v.now.you.some((l) => l.link?.to === `/sale/${'a'.repeat(40)}/slip`));
  assert.deepEqual(v.now.track, { text: 'Tracking number: TRK1', link: null });
  assert.equal(v.ready?.steps.length, 5);
  assert.equal(v.id_card?.heading, 'Add a photo of your ID');
});
test('the app gets the label, the certificate and the tracking page as things it can open', () => {
  const signed = { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) }, tok = 'a'.repeat(40);
  const v = shapeSale(sale({ status: 'label_sent', signed, carrier: 'UPS', tracking: '1Z9', label_doc: { id: 'd1', pdf: true }, ready_steps: ['erase'] }), ctx);
  assert.deepEqual(v.now.you.find((x) => x.link?.kind === 'pdf')?.link?.to, `https://example.test/files/d1?t=${tok}`);
  assert.deepEqual(v.now.track?.link, { label: 'Track it with UPS', to: 'https://www.ups.com/track?tracknum=1Z9', kind: 'web' });
  assert.deepEqual(v.ready?.steps.filter((x) => x.done).map((x) => x.key), ['erase']);
  const paid = shapeSale(sale({ status: 'paid_out', signed, final_cents: 20000, certificate: { code: 'AAAA-BBBB-CCCC-DDDD' } }), ctx);
  assert.deepEqual(paid.now.you[0]?.link, { label: 'Download the certificate (PDF)', to: `https://example.test/sale/${tok}/certificate`, kind: 'pdf' });
  assert.equal(shapeSale(sale(), ctx).now.you[0]?.link, null);
});
test('an ended sale has no steps and says why', () => {
  const v = shapeSale(sale({ status: 'declined' }), ctx);
  assert.equal(v.steps, null);
  assert.equal(v.now.title, 'You declined this offer');
  const e = shapeSale(sale({ status: 'offered', expired: true }), ctx);
  assert.equal(e.accept, null);
  assert.equal(e.now.cta?.to, '/#estimator');
});
test('a final offer shows the price, what was found and no actions on a read-only view', () => {
  const s = sale({ status: 'final_offer_sent', final_cents: 20000, final_offer_reason: 'Screen is cracked.', signed: { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) },
    devices: [{ n: 1, model_name: 'Test Phone', storage: null, quoted: 'Good', graded: 'Fair', unit_cents: 25000, final_unit_cents: 20000, note: 'cracked', lock_state: 'off' }] });
  const v = shapeSale(s, ctx);
  assert.equal(v.final?.heading, 'Your final offer: $200');
  assert.equal(v.final?.found, 'What we found: Screen is cracked.');
  assert.deepEqual(v.final?.lines, ['Test Phone: described as Good, graded Fair (cracked)']);
  assert.equal(v.final?.can_act, true);
  assert.equal(shapeSale(s, { ...ctx, readOnly: true }).final?.can_act, false);
  assert.deepEqual(shapeSale({ ...s, photos: [{ id: 'p1', kind: 'intake_photo' }, { id: 'p2', kind: 'device_photo' }] }, ctx).final?.inspection_photos, ['p1']);
});
test('the ID card is not shown when ID is not required, or already approved', () => {
  const signed = { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) };
  assert.equal(shapeSale(sale({ status: 'accepted', signed, id_required: false }), ctx).id_card, null);
  assert.equal(shapeSale(sale({ status: 'accepted', signed, identity: 'approved' }), ctx).id_card, null);
  assert.equal(shapeSale(sale({ status: 'accepted', signed, identity: 'pending' }), ctx).id_wait?.startsWith('Your ID is with us'), true);
  const rej = shapeSale(sale({ status: 'accepted', signed, identity: 'rejected', identity_reason: 'Blurry.' }), ctx);
  assert.equal(rej.id_card?.heading, 'One thing to fix on your ID');
  assert.equal(rej.id_card?.reason, 'Blurry.'); assert.equal(rej.id_card?.side, 'id_front');
  assert.ok(rej.now.you.some((x) => x.text === 'Fix one thing on your ID. Blurry.'));
  assert.equal(shapeSale(sale({ status: 'accepted', signed, identity: 'rejected', identity_side: 'back' }), ctx).id_card?.side, 'id_back');
});
test('the tip card appears only while the payout is being prepared and tips are allowed', () => {
  const signed = { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) };
  const base = sale({ status: 'inspected', final_cents: 20000, signed, payout: { status: 'due', amount_cents: 20000, method: 'etransfer', sent_at: null, reference: null } });
  const tip = { allowed: true, payout_cents: 20000, tipped_cents: null, max_cents: 4000, options: [{ pct: 5, cents: 1000 }, { pct: 50, cents: 10000 }] };
  const v = shapeSale(base, { ...ctx, tip });
  assert.ok(v.tip && 'options' in v.tip);
  if (v.tip && 'options' in v.tip) assert.deepEqual(v.tip.options.map((o) => o.cents), [1000]);
  assert.equal(shapeSale(base, { ...ctx, tip: { ...tip, allowed: false } }).tip, null);
  assert.equal(shapeSale(base, { ...ctx, readOnly: true, tip }).tip, null);
  assert.ok(shapeSale(base, { ...ctx, tip: { ...tip, tipped_cents: 500 } }).tip && 'thanks' in shapeSale(base, { ...ctx, tip: { ...tip, tipped_cents: 500 } }).tip!);
});
test('device tests: start card, open test with QR, staff results with loud rows first', () => {
  const grade = { overall: 'B', counts: { pass: 1, fail: 1, skipped: 0, not_possible: 0 } };
  const rows = [{ key: 'a', section: 'Screen', label: 'Touch', outcome: 'pass', grade: null, reason: null, doc_ids: [], found: null }, { key: 'b', section: 'Sound', label: 'Speaker', outcome: 'fail', grade: null, reason: 'crackle', doc_ids: ['x'], found: null }];
  const mk = (t: object) => shapeSale(sale({ tests: [{ n: 1, model_name: 'Test Phone', can_start: true, accessory_cut_cents: 0, self: null, staff: null, ...t }] }), ctx).tests;
  assert.equal(mk({})[0]?.start?.label, 'Get the test code');
  const open = mk({ self: { status: 'open', token: 'b'.repeat(32), finished_at: null, grade, results: rows } })[0];
  assert.equal(open?.open?.to, `/test/${'b'.repeat(32)}`);
  assert.equal(open?.start, null);
  const staff = mk({ staff: { finished_at: '2026-01-05T15:00:00Z', grade, results: rows } })[0];
  assert.equal(staff?.heading, 'What our tests found');
  assert.equal(staff?.results?.loud[0]?.label, 'Speaker');
  assert.deepEqual(staff?.results?.loud[0]?.photos, ['x']);
  assert.match(staff!.intro!, /Grade found: Good/);
  assert.deepEqual(mk({ can_start: false }), []);
});
test('bulk offers list the devices grouped', () => {
  const d = (n: number) => ({ n, model_name: 'Test Phone', storage: '128GB', quoted: 'Good', graded: null, unit_cents: 1, final_unit_cents: null, note: null, lock_state: 'off' });
  assert.equal(grouped([d(1), d(2), d(3)]), '3 x Test Phone 128GB (Good)');
});
test('an offer, a final offer and what was paid show their cents', () => {
  const h = { name: 'Sam', email: 'sam@example.test', identity: 'none', paid_cents: 28499, payout_method: null, requests: [], sales: [] };
  assert.match(String(shapeHome(h, { first_name: 'Sam', terms_due: false, unread: 0, codes: [], watches: [] }).paid_line), /\$284\.99\./);
  assert.match(JSON.stringify(shapeSale(sale({ offer_cents: 30050 }), ctx)), /Accept \$300\.50/);
  assert.match(JSON.stringify(shapeSale(sale({ status: 'final_offer_sent', offer_cents: 30000, final_cents: 28499 }), ctx)), /\$284\.99/);
});
test('home: waiting count, unread note, id note and bonus codes', () => {
  const h = { name: 'Sam', email: 'sam@example.com', identity: 'none', paid_cents: 5000, payout_method: null, requests: [{ token: 't', created_at: '2026-01-02T15:00:00Z', device: null }],
    sales: [{ id: 'i1', code: 'BB-TEST01', title: 'Test Phone', status: 'offered', offer_cents: 25000, final_cents: null, created_at: '2026-01-02T15:00:00Z' }, { id: 'i2', code: 'BB-TEST02', title: 'Other', status: 'received', offer_cents: 10000, final_cents: 9000, created_at: '2026-01-01T15:00:00Z' }] };
  const v = shapeHome(h, { first_name: 'Sam', terms_due: true, unread: 2, codes: [{ code: 'TESTBONUS', cents: 1000, min_sale_cents: 10000, expires_at: '2026-02-01T15:00:00Z' }], watches: [] });
  assert.equal(v.title, 'Sam, your account');
  assert.equal(v.unread_note, 'You have 2 new updates');
  assert.equal(v.waiting_note, 'One sale is waiting for your answer.');
  assert.ok(v.id_note);
  assert.equal(v.sales[1]?.amount, '$90');
  assert.equal(v.sales[0]?.status, 'Offer waiting for you');
  assert.equal(v.requests[0]?.text, 'Your request, sent January 2, 2026');
  assert.match(v.codes[0]!, /^TESTBONUS: \$10 extra on your next sale of \$100 or more, good until February 1, 2026/);
  assert.equal(v.paid_line, 'Paid to you so far: $50. Signed in as sam@example.com.');
  assert.equal(shapeHome(h, { first_name: 'there', terms_due: false, unread: 1, codes: [], watches: [] }).title, 'Your account');
  assert.deepEqual(v.checks, []);
  assert.equal(v.start, null);
  assert.equal(shapeHome({ ...h, sales: [], requests: [] }, { first_name: 'Sam', terms_due: false, unread: 0, codes: [], watches: [] }).start?.steps.length, 3);
  const c = shapeHome({ ...h, data_checks: [{ key: 'seller_payout', severity: 'blocking', message: 'No payout method is chosen.', fix: 'Choose how to be paid.' }] }, { first_name: 'Sam', terms_due: false, unread: 0, codes: [], watches: [] });
  assert.deepEqual(c.checks, [{ key: 'seller_payout', blocking: true, text: 'Must fix: No payout method is chosen. Choose how to be paid.' }]);
  const bill = { severity: 'blocking', message: 'The bill of sale is not signed.', fix: 'The seller signs it from the sale page in their account. Nothing is paid before that.' };
  assert.deepEqual(shapeHome({ ...h, data_checks: [{ key: 'sale_agreement', ...bill }, { key: 'sale_agreement', ...bill }] }, { first_name: 'Sam', terms_due: false, unread: 0, codes: [], watches: [] }).checks.map((x) => x.text), ['Must fix: The bill of sale is not signed. Sign it on the page of the sale. Nothing is paid before that.']);
  // no check that a seller reads talks about "the seller": every key of app.data_check with such words has its own (0088, 0121)
  const staff = [{ key: 'sale_name_mismatch', severity: 'warning', message: 'The name signed on the bill of sale is not the name on the account.', fix: 'Check the ID against the name signed. The seller signs again if it is wrong.' }, { key: 'seller_payout_name', severity: 'warning', message: 'The bank account is in another name.', fix: 'Payouts go only to the seller. Use an account in the seller\'s own name.' }];
  for (const x of shapeHome({ ...h, data_checks: staff }, { first_name: 'Sam', terms_due: false, unread: 0, codes: [], watches: [] }).checks) assert.doesNotMatch(x.text, /the seller|check the id/i);
});
test('updates, rewards, profile', () => {
  const u = shapeUpdates({ unread: 1, rows: [{ id: '1', title: 'T', body: 'B', link: '/account/profile', urgent: true, at: '2026-01-02T15:00:00Z', read: false }, { id: '2', title: 'T2', body: 'B2', link: 'https://x.test', urgent: false, at: '2026-01-02T15:00:00Z', read: true }] });
  assert.equal(u.rows[0]?.link?.label, 'Open payout details');
  assert.equal(u.rows[0]?.urgent, true);
  assert.equal(u.rows[1]?.link, null);
  const r = shapeRewards({ tier: 'silver', label: 'Silver', devices: 2, birth_md: '03-07', perk: 'A perk.', next: { label: 'Gold', devices: 5 }, tiers: [{ label: 'Silver', min_devices: 1, perk: 'P' }], codes: [{ code: 'C1', cents: 500, expires_at: '2026-02-01T15:00:00Z', used: true, kind: 'birthday' }] });
  assert.equal(r.summary, '2 devices sold to us in the last two years. A perk.');
  assert.equal(r.next, '3 more to reach Gold.');
  assert.equal(r.birthday, 'Birthday saved: March 7.');
  assert.equal(r.codes[0], 'C1: $5 birthday bonus, used');
  const p = shapeProfile({ email: 'sam@example.com', phone: null, payout_method: 'cheque', payout_detail: 'secret', methods: [{ id: 'cheque', label: 'cheque', detail_label: null }, { id: 'bank', label: 'direct deposit', detail_label: null }], bank: { last4: '1234', verified: false } }, { has_password: false });
  assert.equal(p.payout_detail, '');
  assert.equal(p.methods[0]?.label, 'Cheque');
  assert.equal(p.show_bank, true);
  assert.equal(p.bank_line, 'On file: account ending 1234. We will call you to confirm it before we pay to it.');
  assert.equal(JSON.stringify(p).includes('account_no'), false);
});
test('the packing slip draws Code 39 for the sale code', () => {
  const b = code39('BB-1');
  assert.equal(b.bars.length, 6 * 5);
  assert.ok(b.width > 0 && b.bars.every(([x, w]) => x >= 0 && x + w <= b.width && (w === 1 || w === 3)));
  const s = shapeSlip({ code: 'BB-TEST01', quantity: 2, devices: [{ n: 1, model_name: 'Test Phone', storage: '128GB', quoted: 'Good', graded: null, unit_cents: 1, final_unit_cents: null, note: null, lock_state: 'off' }], signed: { name: 'Sam Tester' } });
  assert.equal(s.rows[0]?.[1], 'Sam Tester');
  assert.equal(s.rows[1]?.[1], 'Test Phone, 128GB');
});
test('request page: status words, accept-now only with a valid quote, redirect token kept', () => {
  const q = { unit_price_cents: 20000, quantity: 2, valid_until: '2026-02-01T15:00:00Z', expired: false, model_name: 'Test Phone', storage: '128GB', condition_label: 'Good' };
  const r = shapeRequest({ kind: 'sell', created_at: '2026-01-02T15:00:00Z', device: { model_name: 'Test Phone', storage: '128GB', condition_label: 'Good' }, company: null, first_name: 'Sam', status: 'received', quote: q, sale_token: null, can_accept_now: true }, { email: 'help@example.test', reply: 'within a day' });
  assert.equal(r.now.title, 'We have your request');
  assert.equal(r.now.we, 'A person reads it and replies within a day.');
  assert.equal(r.accept?.text.startsWith('Take $400 today'), true);
  assert.equal(r.rows.at(-1)?.[1], '$200 each, held until February 1, 2026');
  assert.equal(shapeRequest({ ...{ kind: 'sell', created_at: '2026-01-02T15:00:00Z', device: {}, company: null, first_name: '', status: 'closed' as const, quote: null, sale_token: 'z', can_accept_now: false } }, { email: null, reply: null }).sale_token, 'z');
});
test('partner page', () => {
  const p = shapePartner({ name: 'Test Partner', slug: 'test-partner', commission_cents: 1000, active: false, leads_30d: 2, leads: 5, owed_cents: 3000, paid_cents: 2000, earnings: [{ at: '2026-01-02T15:00:00Z', cents: 1000, paid_at: null, device: 'Test Phone' }] }, 'https://example.test');
  assert.equal(p.link, 'https://example.test/?ref=test-partner');
  assert.ok(p.paused);
  assert.equal(p.earnings[0]?.right, '$10.00 (owed)');
  assert.equal(p.stats[2]?.[1], '$30.00');
});

test('a list of devices: each with its own price on the request, the offer and the final offer', () => {
  const L = (o: object) => ({ n: 1, ask_us: false, model: 'm', model_name: 'Test Phone', storage: '128GB', condition: 'good', condition_label: 'Good', carrier_locked: false, quantity: 1, unit_price_cents: 25000, line_cents: 25000, valid_until: '2026-01-09T15:00:00Z', ...o });
  const r = shapeRequest({ kind: 'sell', created_at: '2026-01-02T15:00:00Z', device: { model_name: '3 devices: Test Phone and Test Pad', device_count: '3' }, company: null, first_name: 'Sam', status: 'received', quote: null, sale_token: null, can_accept_now: false,
    list: { devices: 3, total_cents: 50000, ask_us_devices: 1, valid_until: '2026-01-09T15:00:00Z', lines: [L({ quantity: 2, line_cents: 50000 }), L({ n: 2, model_name: 'Test Pad', ask_us: true, unit_price_cents: null, line_cents: null })] } }, { email: null, reply: null });
  assert.deepEqual(r.list?.rows.map((x) => [x.name, x.amount]), [['Test Phone x 2', '$250 each'], ['Test Pad', 'Ask us']]);
  assert.equal(r.list?.total, '$500'); assert.match(r.list!.note, /^"Ask us" means/); assert.ok(!r.rows.some(([k]) => k === 'Device' || k === 'Devices'));
  const d = (n: number, o: object) => ({ n, model_name: 'Test Phone', storage: '128GB', quoted: 'Good', graded: null, unit_cents: 25000, final_unit_cents: null, note: null, lock_state: 'none', ...o });
  const offer = shapeSale(sale({ quantity: 2, offer_cents: 45000, devices: [d(1, {}), d(2, { model_name: 'Test Pad', unit_cents: 20000 })] }), ctx);
  assert.deepEqual(offer.accept?.rows.map((x) => x.amount), ['$250', '$200']);
  const fin = shapeSale(sale({ status: 'final_offer_sent', quantity: 2, offer_cents: 45000, final_cents: 40000, devices: [d(1, { graded: 'Fair', final_unit_cents: 20000 }), d(2, { model_name: 'Test Pad', unit_cents: 20000, final_unit_cents: 20000 })] }), ctx);
  assert.deepEqual(fin.final?.rows.map((x) => x.amount), ['$200 (was $250)', '$200']);
  assert.deepEqual(shapeSale(sale(), ctx).accept?.rows, []);
});
test('the app asks the signed-in seller for the new signature, shows why, and keeps the earlier copy', () => {
  const s = sale({ status: 'received', signed: null, sign_again: { reason: 'The name is wrong', asked_at: '2026-01-03T15:00:00Z', bill_text: 'The new bill.' }, replaced: [{ id: 'c1', name: 'Sam Tset', signed_at: '2026-01-02T15:00:00Z' }] });
  const v = shapeSale(s, ctx);
  assert.equal(v.accept, null);
  assert.equal(v.again?.why, 'Why: The name is wrong');
  assert.equal(v.again?.bill_text, 'The new bill.');
  assert.equal(v.again?.declares.length, 4);
  assert.match(v.replaced[0]!.text, /^Earlier copy, replaced: signed by Sam Tset on /);
  assert.equal(shapeSale(s, { ...ctx, account: false }).again, null);
  assert.equal(shapeSale(sale({ status: 'received', signed: { at: '2026-01-03T15:00:00Z', name: 'Sam Tester', sha256: 'f'.repeat(64) } }), ctx).again, null);
});
