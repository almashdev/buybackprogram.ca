import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextForRequest, nextStep, readySteps, stop, trackingUrl, type StepSale } from './next-step.ts';

const sale = (o: Partial<StepSale> = {}): StepSale => ({ token: 'a'.repeat(40), status: 'offered', kind: 'online', title: 'iPhone 13', route: 'mail', offer_cents: 30500, final_cents: null, expired: false, expires_at: '2026-01-09T15:00:00Z', carrier: null, tracking: null, dropoff_at: null, dropoff_address: null,
  received_at: null, return_reason: null, return_tracking: null, return_days: 7, signed: null, identity: 'none', id_required: true, payout: null, payout_time: 'within one business day of you accepting the final offer', devices: [{ type: 'iphone' }], ...o });
const signed = { at: 'x' };
const ALL = ['requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed', 'declined', 'expired', 'return_due', 'returned', 'cancelled'];

test('every status says what happens now, with no double full stop', () => {
  for (const status of ALL) for (const kind of ['online', 'bulk']) for (const s of [null, signed]) {
    const n = nextStep(sale({ status, kind, signed: s, received_at: '2026-01-05T20:05:00Z', dropoff_at: '2026-01-05T20:05:00Z', final_cents: 20000, answer_by: '2026-01-09T15:00:00Z', payout: { status: 'sent', amount_cents: 20000, sent_at: '2026-01-05T20:05:00Z', reference: 'ABC' }, return_reason: 'Declined by the seller.' }), { account: true });
    assert.ok(n.title && n.you.length, status);
    assert.doesNotMatch(JSON.stringify(n), /\.\.|undefined|null [a-z]/, status);
  }
});
test('deadlines come from the sale', () => {
  assert.equal(nextStep(sale(), { account: true }).by, 'Sign by January 9, 2026.');
  assert.equal(nextStep(sale({ status: 'final_offer_sent', final_cents: 1, answer_by: '2026-02-03T15:00:00Z' }), { account: true }).by, 'Please answer by February 3, 2026.');
  assert.equal(nextStep(sale({ status: 'dropoff_booked', signed, dropoff_at: '2026-01-05T20:05:00Z' }), { account: true }).by, 'Come on January 5, 3:05 p.m.');
  assert.equal(nextStep(sale({ status: 'return_due', return_due_by: '2026-01-12' }), { account: true }).by, 'It ships by January 12, 2026.');
});
test('the ID is asked for until it is with us, and never after the payout', () => {
  const asks = (o: Partial<StepSale>) => nextStep(sale({ signed, ...o }), { account: true }).you.some((t) => t.link?.to === '#your-id');
  assert.ok(asks({ status: 'received' })); assert.ok(asks({ status: 'inspected', identity: 'rejected' }));
  assert.ok(!asks({ status: 'received', identity: 'pending' })); assert.ok(!asks({ status: 'paid_out' })); assert.ok(!asks({ status: 'received', id_required: false }));
});
test('tracking opens the carrier we know and stays a plain number for any other', () => {
  assert.match(trackingUrl('Canada Post', '1234 5678')!, /^https:\/\/www\.canadapost-postescanada\.ca\/.*=12345678$/);
  assert.match(trackingUrl('Purolator Express', 'P1')!, /purolator\.com.*pin=P1$/); assert.match(trackingUrl('UPS', '1Z9')!, /ups\.com.*tracknum=1Z9$/); assert.match(trackingUrl('FedEx Ground', '7')!, /fedex\.com.*trknbr=7$/);
  assert.equal(trackingUrl('Groups Courier', '1'), null); assert.equal(trackingUrl('Canada Post', null), null);
});
test('the get-ready steps fit the device, keep their ticks and end when it is with us', () => {
  const r = readySteps(sale({ status: 'accepted', signed, ready_steps: ['back_up'] }))!;
  assert.deepEqual(r.map((x) => [x.key, x.done]), [['back_up', true], ['sign_out', false], ['erase', false], ['sim', false], ['pack', false]]);
  assert.ok(r[1]!.lines.length === 1 && r[1]!.lines[0]!.link!.to === '/guides/sign-out-of-icloud-and-turn-off-find-my');
  assert.ok(!readySteps(sale({ status: 'accepted', signed, devices: [{ type: 'macbook' }] }))!.some((x) => x.key === 'sim'));
  assert.equal(readySteps(sale({ status: 'accepted', signed, devices: [{ type: null }] }))![0]!.lines.length, 3);
  assert.equal(readySteps(sale({ status: 'received', signed })), null); assert.equal(readySteps(sale({ status: 'accepted' })), null);
});
test('a request says when we reply and how long the quote is held', () => {
  const n = nextForRequest({ status: 'received', can_accept_now: true, quote: { valid_until: '2026-01-09T15:00:00Z', expired: false } }, 'within 2 hours');
  assert.equal(n.we, 'A person reads it and replies within 2 hours.'); assert.equal(n.by, 'Your quote is held until January 9, 2026.');
  assert.equal(stop('3:05 p.m.'), '3:05 p.m.'); assert.equal(stop('Done'), 'Done.');
});
test('a declined final offer is told to the seller about themselves, not about "the seller"', () => {
  for (const status of ['return_due', 'returned']) assert.match(nextStep(sale({ status, return_reason: 'The seller declined the final offer' }), { account: true }).we ?? '', /^You declined the final offer/);
});
test('a new signature that is asked for comes first, and the other steps stay', () => {
  const s = sale({ id: 's1', status: 'label_sent', signed: null, sign_again: { reason: 'The name is wrong' } });
  const a = nextStep(s, { account: true }), b = nextStep(s, { account: false });
  assert.equal(a.title, 'Sign the bill of sale again');
  assert.equal(a.you[0]!.text, 'We need a new signature: The name is wrong.');
  assert.equal(a.you[0]!.link?.to, '#sign');
  assert.equal(b.you[0]!.link?.to, '/account/sales/s1', 'only the signed-in seller signs again');
  assert.ok(a.you.some((t) => t.link?.to === '#your-id') && a.you.length > 2 && !a.you.some((t) => t.text === 'Nothing right now.'));
  assert.ok(!a.you.some((t) => t.link?.to.endsWith('/slip')), 'no packing slip before the new signature: its page answers 404');
  assert.equal(readySteps(s)?.length, 5);
  assert.notEqual(nextStep({ ...s, status: 'cancelled' }, { account: true }).title, a.title);
});
