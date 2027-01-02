import { shortWhen, stop } from '../../lib/dates.ts';

/** What staff with the shop see of the emails about new devices (0174), on the site and in the app. Counts only, never who. */
export interface ShopNewsStats { open: boolean; people: number; waiting: number; kinds: Array<{ label: string; n: number }>; last_at: string | null; last_people: number }
const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
export function newsLines(s: ShopNewsStats): string[] {
  const kinds = s.kinds.filter((k) => k.n).map((k) => `${k.label} ${k.n}`).join(', ');
  return [
    ...(s.open ? [] : ['The form is hidden and nothing is sent: our mailing address is not in Settings, or an Admin switched this email off.']),
    `${s.people === 1 ? '1 person gets' : `${s.people} people get`} an email when a device of their choice is listed, at most once a day.${s.waiting ? ` ${people(s.waiting)} still ${s.waiting === 1 ? 'has' : 'have'} to press the button in our first email.` : ''}`,
    ...(kinds ? [`By kind: ${kinds}.`] : []),
    s.last_at ? `Last email: ${stop(`${shortWhen(s.last_at)}, to ${people(s.last_people)}`)}` : 'No email has gone out yet.'
  ];
}
