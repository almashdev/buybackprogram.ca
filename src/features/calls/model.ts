// A booked call, the parts with no screen: the available times by day, and the calendar invite. Pure, unit tested.
import { icsAttachment } from '@almash/kit/calendar';
import { clockTime, weekDay } from '../../lib/dates.ts';

/** What app.call_page() answers. With a token it is about one lead. */
export interface CallPageData { minutes: number; slots: string[]; first_name?: string; company?: string | null; phone_end?: string | null; has_email?: boolean;
  call?: { starts_at: string; when: string; with: string; started: boolean } | null; last?: { when: string; cancelled: boolean } | null }
export interface SlotDay { day: string; times: Array<{ value: string; label: string }> }
/** The available times under the day they are on in Toronto, in the order they come. */
export function slotDays(slots: string[]): SlotDay[] {
  const out: SlotDay[] = [];
  for (const value of slots) {
    const day = weekDay(value), t = { value, label: clockTime(value) };
    if (out.at(-1)?.day === day) out.at(-1)!.times.push(t); else out.push({ day, times: [t] });
  }
  return out;
}

/** The facts the database sends with the email (app.outbox_due). */
export interface Invite { cancel: boolean; id: string; seq: number; starts: string; ends: string; with: string; token: string }
/** One event for one call: the same id each time and a higher number for a change, so a calendar moves it and never doubles it. */
export function callInvite(i: Invite, o: { to: string; origin: string; sales: string }) {
  const [, name = 'BuyBack Program', email = ''] = /^(.*?)\s*<([^>]+)>$/.exec(o.sales) ?? [];
  return icsAttachment({ method: i.cancel ? 'CANCEL' : 'REQUEST', uid: `call-${i.id}@buybackprogram.ca`, sequence: Number(i.seq), start: new Date(i.starts), end: new Date(i.ends), prodId: '-//BuyBack Program//Calls//EN',
    summary: 'Call with BuyBack Program', description: `${i.with} from our team calls you on the number you gave us.\nMove or cancel the call: ${o.origin}/call/${i.token}`, location: 'By phone: we call you', organizer: { name, email }, attendee: { email: o.to } }, i.cancel ? 'cancelled.ics' : 'call.ics');
}

export type CallForm = { ok: true; token?: string; when?: string } | { ok: false; message: string };
/** What is missing in a form, in the words beside its button. */
export function callMissing(v: (k: string) => string, need: { name?: boolean; phone?: boolean; email?: boolean }): string[] {
  return [!v('at') && 'A time for the call', need.name && !v('name') && 'Your name', need.phone && !v('phone') && 'Your phone number', need.email && !v('email') && 'Your email address'].filter((x): x is string => !!x).map((x) => `${x} is missing.`);
}
