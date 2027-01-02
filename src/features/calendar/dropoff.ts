// A drop-off as a calendar event (0174): the invite an email carries, the file of "Add to my calendar", and the private feed of a staff
// member. The database says what is in it (app.dropoff_invite, app.staff_calendar_read); the kit writes the iCalendar text. Pure.
import { buildIcs, VTIMEZONE, type IcsEvent, type IcsMethod } from '@almash/kit/calendar';

export interface Invite { method: 'REQUEST' | 'CANCEL'; id: string; seq: number; start: string; minutes: number; code: string; title: string; address: string; token: string }
export interface Feed { minutes: number; events: Array<{ id: string; seq: number; start: string; code: string; title: string }> }
const ORGANIZER = { name: 'BuyBack Program', email: 'sales@buybackprogram.ca' }, PROD = '-//BuyBack Program//Drop-offs//EN';
const span = (start: string, minutes: number) => ({ start: new Date(start), end: new Date(Date.parse(start) + minutes * 60_000) });

/** The seller's event. The UID is the sale's, so a new time moves the same event and a cancellation takes it out. */
export function inviteEvent(i: Invite, o: { origin: string; to?: string; stamp?: Date }): IcsEvent {
  const method: IcsMethod = o.to ? i.method : 'PUBLISH';
  return { method, uid: `dropoff-${i.id}@buybackprogram.ca`, sequence: i.seq, ...span(i.start, i.minutes), summary: `Drop off ${i.title} at BuyBack Program`, location: i.address, organizer: ORGANIZER, attendee: o.to ? { email: o.to } : undefined, stamp: o.stamp, prodId: PROD,
    description: `Sale ${i.code}. Bring the device and a piece of government photo ID.\n${o.origin}/sale/${i.token}` };
}
/** Every booked drop-off of the desk as one calendar. No name, number, address or amount. */
export function staffFeed(f: Feed, origin: string, stamp = new Date()): string {
  const events = f.events.map((e) => {
    const t = buildIcs({ method: 'PUBLISH', uid: `desk-${e.id}@buybackprogram.ca`, sequence: e.seq, ...span(e.start, f.minutes), summary: `Drop-off ${e.code}: ${e.title}`, description: `${origin}/staff/sales/${e.id}`, organizer: ORGANIZER, stamp });
    return t.slice(t.indexOf('BEGIN:VEVENT'), t.indexOf('END:VCALENDAR'));
  });
  return `${['BEGIN:VCALENDAR', `PRODID:${PROD}`, 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:BuyBack drop-offs', 'X-WR-TIMEZONE:America/Toronto', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...VTIMEZONE].join('\r\n')}\r\n${events.join('')}END:VCALENDAR\r\n`;
}
export const ICS_HEADERS = { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
/** The private address of a staff member, and the same one as the link a phone or a Mac subscribes with. */
export const staffCalendarUrl = (origin: string, token: string) => `${origin}/calendar/staff/${token}.ics`;
export const subscribeUrl = (url: string) => url.replace(/^https?:/, 'webcal:');
