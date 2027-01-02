import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callInvite, callMissing, slotDays } from './model.ts';

test('available times stand under their Toronto day, also over midnight in UTC and a clock change', () => {
  const d = slotDays(['2027-03-13T01:00:00+00:00', '2027-03-13T14:00:00+00:00', '2027-03-15T13:00:00+00:00']);
  assert.deepEqual(d.map((x) => [x.day, x.times.map((t) => t.label)]), [['Friday, March 12', ['8:00 p.m.']], ['Saturday, March 13', ['9:00 a.m.']], ['Monday, March 15', ['9:00 a.m.']]]);
  assert.deepEqual(slotDays([]), []);
});
const I = { cancel: false, id: '00000000-0000-4000-8000-000000000001', seq: 0, starts: '2027-01-07T15:20:00+00:00', ends: '2027-01-07T15:40:00+00:00', with: 'Dana', token: 'abc' };
const O = { to: 'lee@example.test', origin: 'https://buybackprogram.ca', sales: 'BuyBack Program <sales@example.test>' };
const text = (i: typeof I) => Buffer.from(callInvite(i, O).content, 'base64').toString().replace(/\r\n /g, '');
test('the invite is one event that moves and is withdrawn by its id', () => {
  const a = text(I), b = text({ ...I, seq: 1, starts: '2027-01-08T15:20:00+00:00', ends: '2027-01-08T15:40:00+00:00' }), c = text({ ...I, seq: 2, cancel: true });
  const line = (t: string, k: string) => t.split('\r\n').find((l) => l.startsWith(k));
  assert.match(a, /METHOD:REQUEST/); assert.match(a, /DTSTART;TZID=America\/Toronto:20270107T102000/); assert.match(a, /ORGANIZER;CN=BuyBack Program:mailto:sales@example.test/); assert.match(a, /mailto:lee@example.test/);
  assert.equal(line(a, 'UID'), line(b, 'UID')); assert.equal(line(b, 'SEQUENCE'), 'SEQUENCE:1'); assert.match(c, /METHOD:CANCEL/); assert.match(c, /STATUS:CANCELLED/);
  assert.match(callInvite({ ...I, cancel: true }, O).content_type, /method=CANCEL/);
});
test('a form says what is missing', () => {
  assert.deepEqual(callMissing((k) => (k === 'name' ? 'Lee' : ''), { name: true, phone: true }), ['A time for the call is missing.', 'Your phone number is missing.']);
  assert.deepEqual(callMissing(() => 'x', { name: true, phone: true, email: true }), []);
});
