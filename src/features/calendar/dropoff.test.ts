import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteEvent, staffFeed, staffCalendarUrl, subscribeUrl, type Invite } from './dropoff.ts';
import { buildIcs } from '@almash/kit/calendar';

const inv: Invite = { method: 'REQUEST', id: '00000000-0000-4000-8000-000000000001', seq: 0, start: '2027-03-01T19:30:00Z', minutes: 30, code: 'BB-AAAAAA', title: 'iPhone 13, 128GB', address: '100 Example Street, Toronto', token: 'a'.repeat(64) };
const o = { origin: 'https://buybackprogram.ca', to: 'dana@example.test' };
const unfold = (s: string) => s.replace(/\r\n /g, '');
test('the invite, its new time and its cancellation are one event', () => {
  const [a, b, c] = [inv, { ...inv, seq: 1, start: '2027-03-02T19:30:00Z' }, { ...inv, seq: 2, method: 'CANCEL' as const }].map((x) => unfold(buildIcs(inviteEvent(x, o))));
  for (const t of [a!, b!, c!]) assert.match(t, /UID:dropoff-00000000-0000-4000-8000-000000000001@buybackprogram\.ca\r\n/);
  assert.match(a!, /METHOD:REQUEST[\s\S]+SEQUENCE:0[\s\S]+DTSTART;TZID=America\/Toronto:20270301T143000\r\nDTEND;TZID=America\/Toronto:20270301T150000/);
  assert.match(a!, /LOCATION:100 Example Street\\, Toronto\r\n/); assert.match(a!, /ATTENDEE;[^\r]+mailto:dana@example\.test/);
  assert.match(b!, /METHOD:REQUEST[\s\S]+SEQUENCE:1[\s\S]+20270302T143000/); assert.match(c!, /METHOD:CANCEL[\s\S]+SEQUENCE:2[\s\S]+STATUS:CANCELLED/);
});
test('the file of the sale page invites nobody', () => { const t = buildIcs(inviteEvent(inv, { origin: o.origin })); assert.match(t, /METHOD:PUBLISH/); assert.doesNotMatch(t, /ATTENDEE/); });
test('the desk calendar: one calendar, each drop-off once, also with none', () => {
  const e = { id: inv.id, seq: 3, start: inv.start, code: 'BB-AAAAAA', title: 'iPhone 13' };
  const t = unfold(staffFeed({ minutes: 45, events: [e, { ...e, id: '00000000-0000-4000-8000-000000000002' }] }, o.origin));
  assert.equal(t.match(/BEGIN:VCALENDAR/g)!.length, 1); assert.equal(t.match(/BEGIN:VEVENT/g)!.length, 2); assert.equal(t.match(/END:VEVENT/g)!.length, 2); assert.equal(t.match(/END:VCALENDAR/g)!.length, 1); assert.equal(t.match(/BEGIN:VTIMEZONE/g)!.length, 1);
  assert.match(t, /SUMMARY:Drop-off BB-AAAAAA: iPhone 13\r\n/); assert.match(t, /DTEND;TZID=America\/Toronto:20270301T151500/); assert.doesNotMatch(t, /ATTENDEE|\$/);
  assert.match(staffFeed({ minutes: 30, events: [] }, o.origin), /END:VTIMEZONE\r\nEND:VCALENDAR\r\n$/);
  assert.equal(subscribeUrl(staffCalendarUrl(o.origin, 'abc')), 'webcal://buybackprogram.ca/calendar/staff/abc.ics');
});
