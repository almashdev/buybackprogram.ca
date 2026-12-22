import 'server-only';
import { headers } from 'next/headers';
import { addressKey, LIMITS, verifyTurnstile } from '@almash/kit/security';
import { cleanLead, dedupeKey, pageField } from '@almash/kit/track';
import { refusalMessage } from '@almash/kit/db';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/request-safety';
import { rpc } from './db';

export async function clientKey(): Promise<{ ip: string | null; key: string | null; ua: string | null }> {
  const h = await headers();
  const ip = clientIp((n) => h.get(n), env.appEnv === 'production');
  return { ip, key: await addressKey(ip, env.visitorSalt), ua: h.get('user-agent') };
}
/** True when the caller is inside the limit. Fails closed for writes when the database refuses. */
export async function allowed(name: string, key: string | null, limit: number = LIMITS.visitorWrite.limit, window: string = LIMITS.visitorWrite.window): Promise<boolean> {
  try { return (await rpc<boolean>('rate_check', { p_key: `${name}:${key ?? 'unknown'}`, p_max: limit, p_window: window })) !== false; } catch { return false; }
}

export type FormResult = { ok: true; token: string; id: string } | { ok: false; message: string; field?: string };

/** Every public form ends here: honeypot, rate limit, bot check, clean, then app.lead_capture (which holds the rules). */
export async function submitLead(raw: Record<string, unknown>): Promise<FormResult> {
  if (typeof raw.website === 'string' && raw.website.trim()) return { ok: true, token: '', id: '' }; // honeypot: say thanks, save nothing
  const who = await clientKey();
  if (!(await allowed('lead', who.key))) return { ok: false, message: 'Too many requests from this connection. Try again in an hour, or call us.' };
  const human = await verifyTurnstile({ secret: env.turnstileSecret || undefined, token: typeof raw.turnstile === 'string' ? raw.turnstile : null, ip: who.ip, allowMissingSecret: env.appEnv !== 'production' || !env.turnstileSecret });
  if (!human) return { ok: false, message: 'The bot check did not pass. Reload the page and try again.' };
  const kind = ['sell', 'bulk', 'contact', 'ask_us', 'buy'].includes(String(raw.kind)) ? String(raw.kind) : 'contact';
  const c = cleanLead({ name: raw.name, email: raw.email, phone: raw.phone, message: raw.message, source: 'website', form: kind, consent_marketing: raw.consent_marketing === true || raw.consent_marketing === 'on', brand: 'buyback' });
  if (!c.ok) return { ok: false, message: c.message, field: c.field };
  const s = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const utm = raw.utm && typeof raw.utm === 'object' ? Object.fromEntries(Object.entries(raw.utm as Record<string, unknown>).filter(([k, v]) => /^(source|medium|campaign|term|content|ref)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)])) : {};
  const bonus = typeof raw.bonus_code === 'string' && /^[A-Za-z0-9]{6,16}$/.test(raw.bonus_code.trim()) ? raw.bonus_code.trim().toUpperCase() : null;
  try {
    const r = await rpc<{ id: string; token: string }>('lead_capture', { p: {
      kind, form: kind, item: kind === 'buy' && typeof raw.item === 'string' && /^S[0-9]{4,8}$/.test(raw.item) ? raw.item : null, name: c.lead.name, email: c.lead.email, phone: c.lead.phone, message: c.lead.message, consent_marketing: c.lead.consent_marketing,
      quote_id: s(raw.quote_id, 36), company: s(raw.company, 160), device_count: s(raw.device_count, 20), device_types: s(raw.device_types, 200), heard_from: s(raw.heard_from, 80), bonus_code: kind === 'sell' ? bonus : null,
      device: { model_name: s(raw.model_name, 80), storage: s(raw.storage, 10), condition_label: s(raw.condition_label, 40), route: raw.route === 'dropoff' ? 'dropoff' : raw.route === 'mail' ? 'mail' : null },
      path: pageField(raw.path) ?? null, visitor: s(raw.vid, 64), referrer: pageField(raw.referrer) ?? null, utm, dedupe_key: dedupeKey({ email: c.lead.email, phone: c.lead.phone, form: `${kind}:${s(raw.quote_id, 36) ?? s(raw.item, 10) ?? s(raw.model_name, 80) ?? ''}`, brand: 'buyback' })
    } });
    return { ok: true, token: r.token, id: r.id };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
