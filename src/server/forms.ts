import 'server-only';
import { headers } from 'next/headers';
import { addressKey, LIMITS, verifyTurnstile } from '@almash/kit/security';
import { readPageRef } from '@almash/kit/personal-page/model';
import { cleanLead, dedupeKey, pageField } from '@almash/kit/track';
import { NEWS_CONSENT, readKinds } from '@/features/shop/news';
import { kindOf } from '@/features/shop/pick';
import { refusalMessage } from '@almash/kit/db';
import { env } from '@/lib/env';
import { cleanItems, leadItems, LIST_UNREAD, WATCH_CONSENT } from '@/lib/quote-list';
import { clientIp } from '@/lib/request-safety';
import { rpc } from './db';

export async function clientKey(): Promise<{ ip: string | null; key: string | null; ua: string | null; /** the staff page this visitor came through (0110) */ page: string | null }> {
  const h = await headers();
  const ip = clientIp((n) => h.get(n), env.appEnv === 'production');
  return { ip, key: await addressKey(ip, env.visitorSalt), ua: h.get('user-agent'), page: readPageRef(h.get('cookie')) };
}
/** True when the caller is inside the limit. Fails closed for writes when the database refuses. */
export async function allowed(name: string, key: string | null, limit: number = LIMITS.visitorWrite.limit, window: string = LIMITS.visitorWrite.window): Promise<boolean> {
  try { return (await rpc<boolean>('rate_check', { p_key: `${name}:${key ?? 'unknown'}`, p_max: limit, p_window: window })) !== false; } catch { return false; }
}

export const human = (token: unknown, ip: string | null) => verifyTurnstile({ secret: env.turnstileSecret || undefined, token: typeof token === 'string' ? token : null, ip, allowMissingSecret: env.appEnv !== 'production' || !env.turnstileSecret });
export const NOT_HUMAN = 'The bot check did not pass. Wait for the check to finish, then try again.';
export type FormResult = { ok: true; token: string; id: string } | { ok: false; message: string; field?: string };

/** Which campaign brought the person: our own keys only. */
export const utmOf = (raw: Record<string, unknown>): Record<string, string> => raw.utm && typeof raw.utm === 'object' ? Object.fromEntries(Object.entries(raw.utm as Record<string, unknown>).filter(([k, v]) => /^(source|medium|campaign|term|content|ref)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)])) : {};

/** Every public form ends here: honeypot, rate limit, bot check, clean, then app.lead_capture (which holds the rules). */
export async function submitLead(raw: Record<string, unknown>): Promise<FormResult> {
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true, token: '', id: '' }; // honeypot: say thanks, save nothing
  const who = await clientKey();
  if (!(await allowed('lead', who.key))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour, or call us.' };
  if (!(await human(raw.turnstile, who.ip))) return { ok: false, message: NOT_HUMAN };
  const kind = ['sell', 'bulk', 'contact', 'ask_us', 'buy'].includes(String(raw.kind)) ? String(raw.kind) : 'contact';
  const c = cleanLead({ name: raw.name, email: raw.email, phone: raw.phone, message: raw.message, source: 'website', form: kind, consent_marketing: raw.consent_marketing === true || raw.consent_marketing === 'on', brand: 'buyback' });
  if (!c.ok) return { ok: false, message: c.message, field: c.field };
  const s = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  // a list of devices: only which devices is read here; the database holds and checks every price
  const { items, about } = leadItems(raw, kind);
  if (items === undefined) return { ok: false, message: LIST_UNREAD };
  const utm = utmOf(raw);
  const bonus = typeof raw.bonus_code === 'string' && /^[A-Za-z0-9]{6,24}$/.test(raw.bonus_code.trim()) ? raw.bonus_code.trim().toUpperCase() : null;
  try {
    const r = await rpc<{ id: string; token: string }>('lead_capture', { p: {
      kind, form: kind, item: kind === 'buy' && typeof raw.item === 'string' && /^S[0-9]{4,8}$/.test(raw.item) ? raw.item : null, pick: kindOf(raw.pick) || null, name: c.lead.name, email: c.lead.email, phone: c.lead.phone, message: c.lead.message, consent_marketing: c.lead.consent_marketing,
      quote_id: items ? null : s(raw.quote_id, 36), ...(items ? { items } : {}), company: s(raw.company, 160), device_count: s(raw.device_count, 20), device_types: s(raw.device_types, 200), heard_from: s(raw.heard_from, 80), bonus_code: kind === 'sell' ? bonus : null,
      device: { model_name: s(raw.model_name, 80), storage: s(raw.storage, 10), condition_label: s(raw.condition_label, 40), route: raw.route === 'dropoff' ? 'dropoff' : raw.route === 'mail' ? 'mail' : null },
      path: pageField(raw.path) ?? null, visitor: s(raw.vid, 64), visit_key: who.key ? `d-${who.key}` : null, page: who.page, referrer: pageField(raw.referrer) ?? null, utm, dedupe_key: dedupeKey({ email: c.lead.email, phone: c.lead.phone, form: `${kind}:${about}`, brand: 'buyback' })
    } });
    return { ok: true, token: r.token, id: r.id };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}

export type WatchResult = { ok: true; message: string } | { ok: false; message: string };
/** A price alert: honeypot, rate limit, bot check, then app.price_watch_add. The phone app cannot
 *  show the web bot check, so it has a tighter limit instead (as submitAppLead). The words agreed to are ours, never the caller's. */
export async function addPriceWatch(raw: Record<string, unknown>, app = false): Promise<WatchResult> {
  const done = (device: string, days: number) => `Done. If this is your first price alert, we sent you an email: press the button in it to start. Then we email you when the price of your ${device} goes up. The alert ends by itself after ${days} days, or when you stop it.`;
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true, message: 'Done.' }; // honeypot
  const who = await clientKey();
  if (!(await allowed('price_watch', who.key, 20, '1 hour'))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour.' };
  if (app && !(await allowed('price_watch_app', who.key, 10, '1 hour'))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour.' };
  if (!app && !(await human(raw.turnstile, who.ip))) return { ok: false, message: NOT_HUMAN };
  const [i] = cleanItems([{ ...raw, quantity: 1 }]) ?? [];
  if (!i || typeof raw.email !== 'string') return { ok: false, message: 'Enter your email address and choose the storage and condition.' };
  try {
    const r = await rpc<{ device: string; days: number }>('price_watch_add', { p: { email: raw.email.slice(0, 254), model: i.model, storage: i.storage, condition: i.condition, consent_text: WATCH_CONSENT, ip_key: who.key, path: pageField(raw.path) ?? null } });
    return { ok: true, message: done(r.device, r.days) };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
/** New shop devices by email (0174): the same guards as a price alert, then app.shop_news_add. */
export async function addShopNews(raw: Record<string, unknown>, app = false): Promise<WatchResult> {
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true, message: 'Done.' }; // honeypot
  const who = await clientKey();
  if (!(await allowed(app ? 'shop_news_app' : 'shop_news', who.key, 10, '1 hour'))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour.' };
  if (!app && !(await human(raw.turnstile, who.ip))) return { ok: false, message: NOT_HUMAN };
  const kinds = readKinds(raw.kinds);
  if (!kinds) return { ok: false, message: 'Choose at least one kind of device.' };
  if (typeof raw.email !== 'string' || !raw.email.trim()) return { ok: false, message: 'Enter your email address.' };
  try {
    await rpc('shop_news_add', { p: { email: raw.email.slice(0, 254), kinds, consent_text: NEWS_CONSENT, ip_key: who.key, path: pageField(raw.path) ?? null } });
    return { ok: true, message: 'Thank you. We sent you an email: press the button in it to start. Already on the list with the same kinds? Then nothing changes.' };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
