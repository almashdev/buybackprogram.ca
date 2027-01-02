import 'server-only';
import { after } from 'next/server';
import { e164 } from '@almash/kit/comms';
import { refusalMessage } from '@almash/kit/db';
import { normaliseEmail, pageField } from '@almash/kit/track';
import { chatSend, chatView } from '@/server/chat';
import { sellerFrom } from './seller-auth';
import { rpc } from '@/server/db';
import { cleanItems, WATCH_CONSENT } from '@/lib/quote-list';
import { addPriceWatch, addShopNews, allowed, clientKey } from '@/server/forms';
import { runMail } from '@/server/mail';
import { siteFacts } from '@/server/site';
import { siteSearch } from '@/server/howto';
import { MobileError, type Handler } from '../registry';
import { buildPage } from './public-build';
import { cleanPath, leadBody } from './public-doc';
import { pageOf, submitAppLead } from './public-lead';
import { unsentFromApp } from '@/server/unsent';

// REQ-094: the public pages of the site for the native app. Every route is public and rate limited; the data is what the site page reads.
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v : null);

export const publicHandlers: Handler[] = [
  // One page of the site as blocks, or { redirect } where the site redirects. Never lists the grids: each address is built when asked.
  { method: 'GET', pattern: '/page', auth: 'public', perMinute: 90, run: async (c) => {
    const path = cleanPath(c.query.get('path'));
    if (!path) throw new MobileError('That page was not found.', 'not_found', 404);
    const doc = await buildPage(path);
    if (!doc) throw new MobileError('That page was not found.', 'not_found', 404);
    return doc;
  } },
  // The contact facts the app shows around the estimator (the same settings as the site).
  { method: 'GET', pattern: '/public/site', auth: 'public', perMinute: 60, run: async () => {
    const s = await siteFacts();
    return { name: s.site_name, phone: s.site_phone || null, whatsapp: s.site_whatsapp || null, email: s.site_email || null, phone_box_on: s.phone_box_on, dropoff_enabled: s.dropoff_enabled, bulk_threshold: s.bulk_threshold, reply_time: s.reply_time_text, fr_on: s.lang_fr_on, watch_consent: WATCH_CONSENT };
  } },
  // The live chat of the site: the same lines, the same answers, the same people. The token of a chat is kept on the phone.
  { method: 'GET', pattern: '/chat', auth: 'public', perMinute: 30, run: async () => ({ on: await rpc<boolean>('setting_bool', { p_key: 'chat_enabled', p_default: true }).catch(() => false), greeting: await rpc<string>('setting_text', { p_key: 'chat_greeting', p_default: '' }).catch(() => '') }) },
  { method: 'GET', pattern: '/chat/:token', auth: 'public', perMinute: 60, run: async (c) => { const v = await chatView(c.params.token!, await sellerFrom(c.headers.get('authorization'))); if (!v) throw new MobileError('That chat has ended. Send a line to start a new one.', 'not_found', 404); return v; } },
  { method: 'POST', pattern: '/chat', auth: 'public', perMinute: 20, write: true, run: async (c) => {
    const b = obj(c.body); const r = await chatSend({ token: b.token, body: b.body, path: '/app' }, await sellerFrom(c.headers.get('authorization')));
    if (!r.ok) throw new MobileError(r.message, 'refused', 422);
    return { token: r.token };
  } },
  { method: 'GET', pattern: '/search', auth: 'public', perMinute: 30, run: async (c) => ({ results: await siteSearch((c.query.get('q') ?? '').trim().slice(0, 80)) }) },
  // Every public form (sell request, bulk, contact, ask us, buy a device): same rules as POST /api/lead on the site.
  { method: 'POST', pattern: '/lead', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const r = leadBody(c.body);
    if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    const out = await submitAppLead(r.raw);
    if (!out.ok) throw new MobileError(out.message, 'refused', 422);
    after(() => runMail().catch(() => undefined));
    return { token: out.token };
  } },
  // A contact typed into one of those forms and not sent yet, "it was sent", "forget it" (the site's POST /api/lead/typed). It answers nothing.
  { method: 'POST', pattern: '/lead/typed', auth: 'public', perMinute: 30, write: true, run: async (c) => { await unsentFromApp(c.body); return {}; } },
  // The estimator's list: every device priced from the table and held (the site's POST /api/quote/list).
  { method: 'POST', pattern: '/quote/list', auth: 'public', perMinute: 30, run: async (c) => {
    const who = await clientKey();
    if (!(await allowed('quote_list', who.key, 120, '1 hour'))) throw new MobileError('Too many quotes from this connection. Try again in an hour.', 'rate', 429);
    const items = cleanItems(obj(c.body).items);
    if (!items) throw new MobileError('Choose the model, storage and condition of each device.', 'bad_request', 400);
    try { return await rpc('quote_list', { p: { items, visitor: null } }); } catch (e) { throw new MobileError(refusalMessage(e), 'refused', 422); }
  } },
  // "Tell me when this price goes up".
  { method: 'POST', pattern: '/price-watch', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const r = await addPriceWatch(obj(c.body), true);
    if (!r.ok) throw new MobileError(r.message, 'refused', 422);
    return { message: r.message };
  } },
  // "Tell me about new devices" in the shop.
  { method: 'POST', pattern: '/shop-news', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const r = await addShopNews(obj(c.body), true);
    if (!r.ok) throw new MobileError(r.message, 'refused', 422);
    return { message: r.message };
  } },
  // "Email me this quote" (the estimator).
  { method: 'POST', pattern: '/quote/keep', auth: 'public', perMinute: 10, run: async (c) => {
    const who = await clientKey();
    if (!(await allowed('quote_keep', who.key))) throw new MobileError('Too many requests. Try again later.', 'rate', 429);
    const b = obj(c.body); const email = normaliseEmail(b.email); const id = uuid(b.quote_id);
    if (!email || !id) throw new MobileError('That email address does not look right.', 'bad_request', 400);
    await rpc('quote_keep', { p: { quote_id: id, email } });
    return { ok: true };
  } },
  // "Prefer a call?" under a quote: call back later, or call now (Sales are rung at once).
  { method: 'POST', pattern: '/phone-box', auth: 'public', perMinute: 10, run: async (c) => {
    const who = await clientKey(); const b = obj(c.body); const now = b.now === true;
    if (!(await allowed(now ? 'call_now' : 'phone_box', who.key, now ? 5 : 10, '1 hour'))) throw new MobileError('Too many requests. Try again later.', 'rate', 429);
    const phone = typeof b.phone === 'string' ? e164(b.phone) : null;
    if (!phone) throw new MobileError('Enter a mobile number with the area code.', 'bad_request', 400);
    try {
      const p = { phone, ip_key: who.key, quote_id: uuid(b.quote_id), path: pageField(b.path) ?? null, visitor: null, page: pageOf(b) };
      return now ? await rpc('site_call_start', { p }) : await rpc('phone_box', { p });
    } catch (e) { throw new MobileError(refusalMessage(e), 'refused', 400); }
  } }
];
