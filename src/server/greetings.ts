import 'server-only';
import { runGreetings, type GreetingRow } from '@almash/kit/greetings/model';
import { greetingVars } from '@/features/greetings/words';
import { rpc } from './db';
import { renderEmail } from './mail';

/** The minute job of the holiday greetings (REQ-132, 0133). greeting_room says how many may still go today: below zero none may
 *  (no mailing address, or marketing email is off), and then no run is opened either. */
export async function runHolidayGreetings(): Promise<{ queued: number; failed: number } | null> {
  const room = await rpc<number>('greeting_room');
  if (room < 0) return null;
  if (room === 0) { await rpc('greeting_open'); return null; } // switched off, no holiday, or today's share is used: what is over is closed
  // read now, not from the site's cached facts: an email never goes without the address
  const company_address = await rpc<string>('setting_text', { p_key: 'company_address', p_default: '' });
  if (!company_address.trim()) return null;
  return runGreetings({
    open: () => rpc('greeting_open'),
    next: (n) => rpc<GreetingRow[]>('greeting_next', { p_limit: n }),
    queue: async (row, words) => {
      const m = await renderEmail('holiday_greeting', { ...greetingVars(row, words), company_address }, row.email);
      return rpc<boolean>('greeting_queue', { p_run: row.run_id, p_email: row.email, p_subject: m.subject, p_html: m.html, p_text: m.text, p_unsubscribe: m.unsubscribe_url });
    }
  }, Math.min(room, 25));
}
