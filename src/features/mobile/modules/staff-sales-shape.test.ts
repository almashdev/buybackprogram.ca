import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, byCity, calendarVM, def, dollarsToCents, htmlBlocks, parsePriceCsv, pickOf, portalRoles, readAct } from './staff-sales-shape.ts';

const ID = '123e4567-e89b-42d3-a456-426614174000';
test('portalRoles', () => {
  assert.deepEqual(portalRoles('sales'), ['sales']);
  assert.deepEqual(portalRoles('x'), []);
  assert.deepEqual(portalRoles(null), []);
});
test('dollarsToCents', () => {
  assert.equal(dollarsToCents('$1,250.50'), 125050);
  assert.equal(dollarsToCents(''), null);
  assert.ok(Number.isNaN(dollarsToCents('abc')));
});
test('readAct builds the same params as the site forms', () => {
  const r = readAct({ name: 'price_set', hidden: { model: 'iphone-13', storage: '128GB', condition: 'good' }, values: { price_cents: '305', active: true } });
  assert.ok(r.ok); if (r.ok) assert.deepEqual(r.p, { model: 'iphone-13', storage: '128GB', condition: 'good', price_cents: 30500, active: true });
  const u = readAct({ name: 'price_set', hidden: { model: 'iphone-13', storage: '128GB', condition: 'good' }, values: { price_cents: '305', active: false } });
  assert.ok(u.ok); if (u.ok) assert.equal('active' in u.p, false);
});
test('readAct refuses bad input', () => {
  assert.equal(readAct({ name: 'nope' }).ok, false);
  assert.equal(readAct({ name: 'lead_claim', hidden: { id: 'x' } }).ok, false);
  assert.equal(readAct({ name: 'sale_note_add', hidden: { id: ID }, values: { body: '  ' } }).ok, false);
  assert.equal(readAct({ name: 'price_set', hidden: { model: 'a', storage: 'b', condition: 'c' }, values: { price_cents: 'x' } }).ok, false);
  assert.equal(readAct({ name: 'todo_add', values: { title: 'a', due: 'tomorrow' } }).ok, false);
  const ok = readAct({ name: 'todo_snooze', hidden: { id: ID, days: '1' } });
  assert.ok(ok.ok); if (ok.ok) assert.equal(ok.p.days, 1);
});
test('an offer on a request with its own quote or list needs no model, one without still does', () => {
  const r = readAct({ name: 'offer_create', hidden: { lead_id: ID }, values: { price_1: '', skip_2: true, box: false } });
  assert.ok(r.ok); if (r.ok) assert.deepEqual(r.p, { lead_id: ID, skip_2: true });
  assert.equal(readAct({ name: 'offer_create', hidden: { lead_id: ID }, values: { model: '', storage: '', condition: 'good' } }).ok, false);
});
test('a walk-in sale chooses the model and the storage from lists, nobody types a model address', () => {
  assert.deepEqual(ACTIONS.sale_walk_in!.fields.filter((x) => x.k === 'model' || x.k === 'storage').map((x) => [x.kind, x.label]), [['pick', 'Model'], ['pick', 'Storage']]);
});
test('no action moves money out', () => {
  // decisions (approve a payout, verify a bank account, the Airwallex switch) are fine; sending or refunding is only behind Face ID and the code
  for (const n of Object.keys(ACTIONS)) assert.ok(!/^(payout_send|payout_fail|payout_awx_queue|partner_pay|campaign_send)$|refund/.test(n), n);
});
test('def fills hidden values and rejects unknown names', () => {
  assert.equal(def('lead_claim', { id: ID }).values.id, ID);
  assert.throws(() => def('nope'));
});
test('pickOf', () => { assert.equal(pickOf('pool', ['open', 'pool'] as const, 'open'), 'pool'); assert.equal(pickOf('x', ['open'] as const, 'open'), 'open'); });
test('parsePriceCsv', () => {
  const r = parsePriceCsv('model,storage,condition,price\niphone-13,128GB,good,$305');
  assert.ok(r.ok); if (r.ok) assert.deepEqual(r.rows, [{ model: 'iphone-13', storage: '128GB', condition: 'good', price: '305' }]);
  assert.equal(parsePriceCsv('a,b\n1,2').ok, false);
  assert.equal(parsePriceCsv('model').ok, false);
});
test('htmlBlocks', () => {
  const b = htmlBlocks('<h3>Claim</h3><p>Do &amp; go</p><ol><li><span class="gd-n" aria-hidden="true">1</span><div class="gd-t">One</div></li><li>Two</li></ol><ul><li>Dot</li></ul>');
  assert.deepEqual(b, [{ t: 'h', text: 'Claim' }, { t: 'p', text: 'Do & go' }, { t: 'li', text: 'One', n: 1 }, { t: 'li', text: 'Two', n: 2 }, { t: 'li', text: 'Dot' }]);
});
test('byCity puts hot cities first', () => {
  const r = byCity([{ city: 'Ajax', region: 'ON', level: 'cold' }, { city: 'Ajax', region: 'ON', level: 'cold' }, { city: 'Toronto', region: 'ON', level: 'hot' }, { city: null, region: null, level: 'warm' }]);
  assert.equal(r[0]!.place, 'Toronto, ON'); assert.equal(r[1]!.total, 2); assert.equal(r[2]!.place, 'Not known');
});
test('bug_report_update is an Admin action with the site form fields', () => {
  const r = readAct({ name: 'bug_report_update', hidden: { id: ID }, values: { status: 'wont_fix', fixed_in: '', note: 'Not a bug' } });
  assert.ok(r.ok); if (r.ok) { assert.equal(r.admin, true); assert.deepEqual(r.p, { id: ID, status: 'wont_fix', fixed_in: '', note: 'Not a bug' }); }
  assert.equal(readAct({ name: 'bug_report_update', hidden: { id: 'x' }, values: {} }).ok, false);
});
test('the prices of one model: only the boxes typed in are sent, in cents, under the keys the database reads', () => {
  const r = readAct({ name: 'prices_model_set', hidden: { model: 'iphone-17' }, values: { c_256gb_like_new: '900', c_256gb_good: '', c_1tb_broken: '$210.50', c_3gb_good: '5' } });
  assert.deepEqual(r.ok && r.p, { model: 'iphone-17', c_256gb_like_new: 90000, c_1tb_broken: 21050 });
  assert.equal(readAct({ name: 'prices_model_set', hidden: { model: 'iphone-17' }, values: { c_256gb_good: 'lots' } }).ok, false);
});
test('the bulk desk and touch-ups send what the website forms send', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  assert.deepEqual(readAct({ name: 'bulk_line_remove', hidden: { id, remove: 'true' } }), { ok: true, name: 'bulk_line_set', p: { id, remove: 'true' }, done: 'Removed.', admin: false });
  const set = readAct({ name: 'bulk_line_set', hidden: { id }, values: { model: 'iPhone 13', storage: '128GB', condition: 'good', quantity: '30', unit_cents: '' } });
  assert.deepEqual(set.ok && set.p, { id, model: 'iPhone 13', storage: '128GB', condition: 'good', quantity: 30 }); // no price typed: the table prices the line
  const long = 'iPhone 13, 128GB, Good, 1\n'.repeat(500), read = readAct({ name: 'bulk_lines_import', hidden: { id }, values: { text: long } });
  assert.equal(read.ok && read.p.text, long.trim()); // the longest list the database takes is not cut
  assert.deepEqual((({ name, p }) => ({ name, p }))(readAct({ name: 'photo_edit_reject', hidden: { id, approve: 'false' } }) as { name: string; p: object }), { name: 'photo_edit_decide', p: { id, approve: 'false' } });
});
test('no action form asks for the same field twice', () => {
  for (const [name, a] of Object.entries(ACTIONS)) assert.equal(new Set(a.fields.map((x) => x.k)).size, a.fields.length, name);
});
test('the calendar of the drop-offs: no address at first, then one to share with a renewal that asks first', () => {
  const none = calendarVM({ token: null }, 'https://x.test'), t = 'a'.repeat(64), one = calendarVM({ token: t, last_read_at: null }, 'https://x.test');
  assert.equal(none.url, null); assert.equal(none.add, null); assert.equal(none.act.confirm, undefined);
  assert.equal(one.url, `https://x.test/calendar/staff/${t}.ics`); assert.equal(one.add, `webcal://x.test/calendar/staff/${t}.ics`); assert.match(one.act.confirm ?? '', /old one stops/);
});
test('asking for a new signature needs the reason the seller reads', () => {
  const r = readAct({ name: 'sale_sign_again', hidden: { id: ID }, values: { reason: 'The name is wrong' } });
  assert.ok(r.ok); if (r.ok) assert.deepEqual(r.p, { id: ID, reason: 'The name is wrong' });
  assert.equal(readAct({ name: 'sale_sign_again', hidden: { id: ID }, values: { reason: ' ' } }).ok, false);
});
