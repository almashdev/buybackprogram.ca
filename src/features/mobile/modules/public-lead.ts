import 'server-only';
import { kindOf } from '@/features/shop/pick';
import { refusalMessage } from '@almash/kit/db';
import { HANDLE_RE } from '@almash/kit/personal-page/model';
import { cleanLead, dedupeKey, pageField } from '@almash/kit/track';
import { leadItems, LIST_UNREAD } from '@/lib/quote-list';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

export type LeadResult = { ok: true; token: string } | { ok: false; message: string; field?: string };

/** The staff page a form came from or after (0110): the page it stands on, else the last one this phone visited. The database checks that it is live. */
export function pageOf(o: Record<string, unknown>): string | null {
  const at = /^\/p\/([^/?#]+)/.exec(pageField(o.path) ?? '')?.[1];
  return [at, o.via].find((h): h is string => typeof h === 'string' && HANDLE_RE.test(h)) ?? null;
}

/** The app's form post, kept the same as the site's submitLead (src/server/forms.ts): honeypot, hourly limit, clean, then lead_capture.
 *  The one difference: the app cannot show the web bot check, so it has no Turnstile token and instead has its own, tighter hourly
 *  limit per connection on top of the per-minute limit in the route file. */
export async function submitAppLead(raw: Record<string, unknown>): Promise<LeadResult> {
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true, token: '' };
  const who = await clientKey();
  if (!(await allowed('lead', who.key)) || !(await allowed('lead_app', who.key, 6, '1 hour'))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour, or call us.' };
  const kind = ['sell', 'bulk', 'contact', 'ask_us', 'buy'].includes(String(raw.kind)) ? String(raw.kind) : 'contact';
  const c = cleanLead({ name: raw.name, email: raw.email, phone: raw.phone, message: raw.message, source: 'website', form: kind, consent_marketing: raw.consent_marketing === true, brand: 'buyback' });
  if (!c.ok) return { ok: false, message: c.message, field: c.field };
  const s = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const bonus = typeof raw.bonus_code === 'string' && /^[A-Za-z0-9]{6,24}$/.test(raw.bonus_code.trim()) ? raw.bonus_code.trim().toUpperCase() : null;
  const { items, about } = leadItems(raw, kind);
  if (items === undefined) return { ok: false, message: LIST_UNREAD };
  try {
    const r = await rpc<{ id: string; token: string }>('lead_capture', { p: {
      kind, form: kind, item: kind === 'buy' && typeof raw.item === 'string' && /^S[0-9]{4,8}$/.test(raw.item) ? raw.item : null, pick: kindOf(raw.pick) || null, name: c.lead.name, email: c.lead.email, phone: c.lead.phone, message: c.lead.message, consent_marketing: c.lead.consent_marketing,
      quote_id: items ? null : s(raw.quote_id, 36), ...(items ? { items } : {}), company: s(raw.company, 160), device_count: s(raw.device_count, 20), device_types: s(raw.device_types, 200), heard_from: s(raw.heard_from, 80), bonus_code: kind === 'sell' ? bonus : null,
      device: { model_name: s(raw.model_name, 80), storage: s(raw.storage, 10), condition_label: s(raw.condition_label, 40), route: raw.route === 'dropoff' ? 'dropoff' : raw.route === 'mail' ? 'mail' : null },
      path: pageField(raw.path) ?? null, page: pageOf(raw), visitor: null, referrer: null, utm: { source: 'app' }, dedupe_key: dedupeKey({ email: c.lead.email, phone: c.lead.phone, form: `${kind}:${about}`, brand: 'buyback' })
    } });
    return { ok: true, token: r.token };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
