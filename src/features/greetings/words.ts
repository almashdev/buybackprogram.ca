import type { GreetingList, GreetingRow, GreetingWords } from '@almash/kit/greetings/model';

// Holiday greetings (REQ-132): the words of this business. We buy devices, so a code adds to what we pay; the kit's own words say "off".
export interface Greetings extends GreetingList { block: 'address' | 'marketing' | null; people: number }
const dollars = (cents: number): string => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export const extra = (bps: number, cents: number): string => `${bps / 100}% more, up to ${dollars(cents)}`;

/** The values of emails/src/emails/holiday_greeting.mjs. A day of remembrance has the words only: no code and no button. */
export const greetingVars = (row: GreetingRow, w: GreetingWords): Record<string, unknown> => ({
  greeting: w.subject, hello: w.hello, message: w.message, has_offer: !row.solemn, has_code: w.code !== null,
  greeting_code: w.code?.code ?? '', extra: w.code ? extra(row.offer.bps ?? 0, row.offer.max_cents ?? 0) : '', code_last_day: w.code?.until ?? '' });

/** Why nothing goes out, or who the next greeting reaches. */
export const greetingNote = (g: Pick<Greetings, 'block' | 'people' | 'settings'>): string => !g.settings.enabled ? 'Switched off: nothing is sent.'
  : g.block === 'address' ? 'Nothing is sent yet: add the mailing address in Settings, site.'
  : g.block === 'marketing' ? 'Nothing is sent: marketing email is off in Settings, email.'
  : `Today it would go to ${g.people} ${g.people === 1 ? 'person' : 'people'} who agreed to our emails.`;

/** What the page says after Save: the address holds the key, never the words. The refusals are those of app.greeting_change. */
export const GREETING_SAID: Record<string, string> = {
  saved: 'Saved.',
  dash: 'Use a comma or a full stop instead of a long dash.',
  numbers: 'Check the numbers and the words: one of them is too small, too large, too short or too long.',
  day: 'Move the day by 7 days at most, not into the past.',
  failed: 'That was not saved. Check each field and press Save again.'
};
