import 'server-only';
import { e164 } from '@almash/kit/comms';
import { refusalMessage } from '@almash/kit/db';
import { cleanLead, pageField } from '@almash/kit/track';
import type { CallForm, CallPageData } from '@/features/calls/model';
import { publicRead, rpc } from './db';
import { allowed, clientKey, human, NOT_HUMAN, utmOf } from './forms';

export const CALL_TOKEN = /^[0-9a-f]{32,80}$/;
export const callPage = (token: string | null): Promise<CallPageData | null> => (token !== null && !CALL_TOKEN.test(token) ? Promise.resolve(null) : rpc<CallPageData | null>('call_page', { p_token: token }));
/** Whether a visitor can pick a time now: no page points at an empty calendar. */
export const callsOpen = (): Promise<boolean> => publicRead('call_open', async () => ((await callPage(null))?.slots.length ?? 0) > 0).catch(() => false);

const BUSY = 'Too many tries from this connection. Wait a little, or call us.';
/** Book, move and cancel, for the website and the phone app. A new person passes the honeypot and the bot check (the app, which cannot
 *  show one, has a tighter limit). By the private link of a lead the link is the key. The rules are in the database. */
export async function submitCall(raw: Record<string, unknown>, app = false): Promise<CallForm> {
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true }; // honeypot
  const who = await clientKey();
  const s = (k: string, n: number) => (typeof raw[k] === 'string' && (raw[k] as string).trim() ? (raw[k] as string).trim().slice(0, n) : null);
  const phone = s('phone', 40), to = phone ? e164(phone) : null;
  if (phone && !to) return { ok: false, message: 'Enter your phone number with its area code.' };
  if (raw.token !== undefined) {
    if (!(await allowed('call_link', who.key, 30, '1 hour'))) return { ok: false, message: BUSY };
    if (typeof raw.token !== 'string' || !CALL_TOKEN.test(raw.token)) return { ok: false, message: 'That link does not work any more. Call us or send us a message.' };
    const email = s('email', 254);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: 'That email address does not look right.' };
    try { return await rpc<CallForm>('call_act', { p: { do: s('do', 10), token: raw.token, at: s('at', 40), phone: to, email, note: s('note', 500), reason: s('reason', 300) } }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  }
  if (!(await allowed('call_new', who.key, app ? 5 : 10, '1 hour'))) return { ok: false, message: BUSY };
  if (!app && !(await human(raw.turnstile, who.ip))) return { ok: false, message: NOT_HUMAN };
  const c = cleanLead({ name: raw.name, email: raw.email, phone: to, message: raw.note, source: 'website', form: 'bulk', consent_marketing: false, brand: 'buyback' });
  if (!c.ok) return { ok: false, message: c.message };
  try {
    return await rpc<CallForm>('call_book_new', { p: { name: c.lead.name, email: c.lead.email, phone: c.lead.phone, note: s('note', 500), company: s('company', 160), device_count: s('device_count', 20), at: s('at', 40),
      path: pageField(raw.path) ?? null, visitor: s('vid', 64), visit_key: who.key ? `d-${who.key}` : null, page: who.page, referrer: pageField(raw.referrer) ?? null, utm: utmOf(raw) } });
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
