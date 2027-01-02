import 'server-only';
import { after } from 'next/server';
import { refusalMessage } from '@almash/kit/db';
import { encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { env } from '@/lib/env';
import { qrMatrix } from '@/portable/checklist/qr';
import { slotDays } from '@/features/calls/model';
import { callPage, submitCall } from '@/server/calls';
import { appChoices } from '@/features/email-choices/model';
import { rpc } from '@/server/db';
import { readChoices, saveFromApp } from '@/server/email-choices';
import { allowed, clientKey } from '@/server/forms';
import { runMail } from '@/server/mail';
import { submitReview } from '@/server/reviews';
import { partnerDo } from '@/server/partner';
import { siteFacts } from '@/server/site';
import { MobileError, type Ctx, type Handler } from '../registry';
import { full, sellerAuthHandlers } from './seller-auth';
import { sellerGoogleHandlers } from './seller-google';
import { sellerPushHandlers } from './seller-push';
import { sellerFileHandlers } from './seller-files';
import { ACT_DONE, TOKEN, UUID, nameSaved, readAct, readBank, readBirthday, readDeleteWord, readName, readProfile, readReview } from './seller-core';
import { matrixRows, shapeHome, shapePartner, shapeProfile, shapeRequest, shapeReview, shapeRewards, shapeSale, shapeSavedQuote, shapeSlip, shapeUpdates, type SaleIn, type TipIn } from './seller-shape';

const mailSoon = () => after(() => runMail().catch(() => undefined));
const refuse = (m: string, code: 'refused' | 'rate' | 'bad_request' | 'not_found' = 'refused'): never => { throw new MobileError(m, code, code === 'rate' ? 429 : code === 'not_found' ? 404 : 422); };
const qr = (url: string) => matrixRows(qrMatrix(url));
const guard = async <T>(f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { if (e instanceof MobileError) throw e; return refuse(refusalMessage(e)); } };

/** One sale as the seller page shows it, by account (id) or by private link (token). The database resolves and checks it. */
async function saleView(by: { id: string; seller: string } | { token: string }): Promise<unknown> {
  const account = 'seller' in by;
  const [s, site] = await Promise.all([account ? rpc<SaleIn | null>('seller_sale', { p_seller: by.seller, p_id: by.id }) : rpc<SaleIn | null>('sale_public', { p_token: by.token }), siteFacts()]);
  if (!s || (!account && s.status === 'requested')) return refuse('That sale was not found.', 'not_found');
  const tip = await rpc<TipIn>('sale_tip_state', { p_token: account ? null : by.token, p_seller: account ? by.seller : null, p_id: account ? by.id : null }).catch(() => null);
  return shapeSale(s, { dropoff: site.dropoff_enabled, tip, account, qr, origin: env.appUrl });
}
/** Accept, decline, final offer, message, tip, test code: the site's sellerAct, same limit, same database function. */
async function act(c: Ctx, by: { id: string; seller: string } | { token: string }): Promise<unknown> {
  const who = await clientKey();
  if (!(await allowed('seller', who.key, 40, '1 hour'))) return refuse('Too many tries from this connection. Wait a little, or call us.', 'rate');
  const a = readAct(c.body, who);
  if (!a.ok) return refuse(a.message);
  const account = 'seller' in by;
  await guard(() => rpc('seller_act', { p_token: account ? null : by.token, p_seller: account ? by.seller : null, p_id: account ? by.id : null, p_action: a.action, p: a.p }));
  if (a.action !== 'ready') mailSoon();
  return { message: ACT_DONE[a.action], sale: await saleView(by) };
}

export const sellerHandlers: Handler[] = [
  ...sellerAuthHandlers,
  ...sellerGoogleHandlers,
  ...sellerPushHandlers,
  ...sellerFileHandlers,
  { method: 'GET', pattern: '/seller/home', auth: 'seller', perMinute: 60, run: async (c) => {
    const me = full(c);
    const [h, n, codes, watches] = await Promise.all([rpc<Parameters<typeof shapeHome>[0]>('seller_home', { p_seller: me.id }), rpc<{ unread: number }>('seller_notices', { p_seller: me.id, p_limit: 1 }),
      rpc<Parameters<typeof shapeHome>[1]['codes']>('seller_bonus_codes', { p_seller: me.id }).catch(() => []),
      rpc<Parameters<typeof shapeHome>[1]['watches']>('seller_price_watches', { p_seller: me.id }).catch(() => [])]);
    return shapeHome(h, { first_name: me.first_name, terms_due: me.terms_due, unread: n.unread, codes, watches });
  } },
  { method: 'POST', pattern: '/seller/watches/:id/stop', auth: 'seller', perMinute: 30, write: true, run: async (c) => {
    if (!UUID.test(c.params.id!)) return refuse('That price alert was not found.', 'not_found');
    await guard(() => rpc('seller_price_watch_stop', { p_seller: c.seller!.id, p_id: c.params.id! }));
    return { message: 'Stopped.' };
  } },
  { method: 'POST', pattern: '/seller/terms/accept', auth: 'seller', perMinute: 10, write: true, run: async (c) => { await rpc('seller_terms_accept', { p_seller: c.seller!.id }); return { ok: true }; } },
  { method: 'GET', pattern: '/seller/updates', auth: 'seller', perMinute: 60, run: async (c) => {
    const n = await rpc<Parameters<typeof shapeUpdates>[0]>('seller_notices', { p_seller: c.seller!.id, p_limit: 50 });
    const out = shapeUpdates(n);
    if (n.unread) await rpc('seller_notices_read', { p_seller: c.seller!.id });
    return out;
  } },
  { method: 'GET', pattern: '/seller/emails', auth: 'seller', perMinute: 60, run: async (c) => appChoices(await readChoices(c.seller!.email, ['seller'])) },
  { method: 'POST', pattern: '/seller/emails', auth: 'seller', perMinute: 60, write: true, run: (c) => saveFromApp(c.seller!.email, 'seller', c.body) },
  { method: 'GET', pattern: '/seller/rewards', auth: 'seller', perMinute: 60, run: async (c) => {
    const r = await rpc<Parameters<typeof shapeRewards>[0] | null>('seller_rewards', { p_seller: c.seller!.id });
    return r ? shapeRewards(r) : refuse('Sign in again to see your rewards.');
  } },
  { method: 'POST', pattern: '/seller/birthday', auth: 'seller', perMinute: 10, write: true, run: async (c) => {
    const b = readBirthday(c.body); if (!b.ok) return refuse(b.message, 'bad_request');
    await guard(() => rpc('seller_birthday_set', { p_seller: c.seller!.id, p_md: b.md }));
    return { message: 'Saved. Thank you.' };
  } },
  { method: 'GET', pattern: '/seller/profile', auth: 'seller', perMinute: 60, run: async (c) => {
    const h = await rpc<Parameters<typeof shapeProfile>[0]>('seller_home', { p_seller: c.seller!.id });
    return shapeProfile(h, { has_password: full(c).has_password });
  } },
  { method: 'POST', pattern: '/seller/profile', auth: 'seller', perMinute: 20, write: true, run: async (c) => {
    await guard(() => rpc('seller_profile_save', { p_seller: c.seller!.id, p: readProfile(c.body) }));
    mailSoon();
    return { message: 'Saved.' };
  } },
  { method: 'POST', pattern: '/seller/name', auth: 'seller', perMinute: 5, write: true, run: async (c) => {
    if (!(await allowed('seller_name', c.seller!.id, 5, '1 day'))) return refuse('You changed your name a few times today. Try again tomorrow, or write to us.', 'rate');
    const r = await guard(() => rpc<{ id_again: boolean }>('seller_name_save', { p_seller: c.seller!.id, p_name: readName(c.body) }));
    mailSoon();
    return { message: nameSaved(r.id_again) };
  } },
  // Direct deposit: the account number is encrypted here before it reaches the database, as on the site. Never returned.
  { method: 'POST', pattern: '/seller/bank', auth: 'seller', perMinute: 10, write: true, run: async (c) => {
    if (!(await allowed('seller_bank', c.seller!.id, 10, '1 hour'))) return refuse('Too many tries. Wait an hour, or call us.', 'rate');
    const b = readBank(c.body); if (!b.ok) return refuse(b.message, 'bad_request');
    let enc: string;
    try { enc = await encryptField(b.digits, fieldKeysFromEnv(process.env)); } catch { return refuse('Bank details cannot be saved right now. Choose another way to be paid, or try again later.'); }
    await guard(() => rpc('seller_bank_save', { p_seller: c.seller!.id, p: { account_holder: b.holder, institution_no: b.institution_no, transit_no: b.transit_no, account_no: enc, account_last4: last4(b.digits) } }));
    mailSoon();
    return { message: 'Saved. We will call you to confirm it before we pay to it.' };
  } },
  { method: 'POST', pattern: '/seller/delete', auth: 'seller', perMinute: 5, write: true, run: async (c) => {
    if (!readDeleteWord(c.body)) return refuse('Type the word delete to confirm.', 'bad_request');
    await guard(() => rpc('seller_delete', { p_seller: c.seller!.id }));
    mailSoon();
    return { message: 'Your account was deleted.' };
  } },
  { method: 'GET', pattern: '/seller/sales/:id', auth: 'seller', perMinute: 60, run: async (c) => {
    if (!UUID.test(c.params.id!)) return refuse('That sale was not found.', 'not_found');
    return saleView({ id: c.params.id!, seller: c.seller!.id });
  } },
  { method: 'POST', pattern: '/seller/sales/:id/act', auth: 'seller', perMinute: 30, write: true, run: async (c) => {
    if (!UUID.test(c.params.id!)) return refuse('That sale was not found.', 'not_found');
    return act(c, { id: c.params.id!, seller: c.seller!.id });
  } },
  // By private link (every email): no account, the link is the key. Same pages, same database checks.
  { method: 'GET', pattern: '/seller/by-link/:token', auth: 'public', perMinute: 60, run: async (c) => {
    if (!TOKEN.test(c.params.token!)) return refuse('That sale was not found.', 'not_found');
    return saleView({ token: c.params.token! });
  } },
  { method: 'POST', pattern: '/seller/by-link/:token/act', auth: 'public', perMinute: 30, write: true, run: async (c) => {
    if (!TOKEN.test(c.params.token!)) return refuse('That sale was not found.', 'not_found');
    return act(c, { token: c.params.token! });
  } },
  { method: 'GET', pattern: '/seller/by-link/:token/slip', auth: 'public', perMinute: 60, run: async (c) => {
    const t = c.params.token!;
    const s = TOKEN.test(t) ? await rpc<SaleIn | null>('sale_public', { p_token: t }) : null;
    if (!s || !s.signed) return refuse('That sale was not found.', 'not_found');
    return shapeSlip({ code: s.code, quantity: s.quantity, devices: s.devices, signed: s.signed });
  } },
  { method: 'GET', pattern: '/seller/by-link/:token/review', auth: 'public', perMinute: 30, run: async (c) => {
    const t = c.params.token!;
    const s = TOKEN.test(t) ? await rpc<SaleIn | null>('sale_public', { p_token: t }) : null;
    if (!s || !['paid_out', 'closed'].includes(s.status)) return refuse('That sale was not found.', 'not_found');
    return shapeReview(s);
  } },
  { method: 'POST', pattern: '/seller/by-link/:token/review', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const who = await clientKey();
    if (!(await allowed('review', who.key, 10, '1 hour'))) return refuse('Too many tries from this connection. Try again later.', 'rate');
    const r = readReview(c.body); if (!r.ok) return refuse(r.message, 'bad_request');
    const done = await submitReview(c.params.token!, r.rating, r.body);
    return done.ok ? { google_url: done.google_url } : refuse(done.message);
  } },
  { method: 'GET', pattern: '/seller/request/:token', auth: 'public', perMinute: 60, run: async (c) => {
    const t = c.params.token!;
    if (/^quote-[0-9a-f-]{36}$/.test(t)) {
      const q = await rpc<Parameters<typeof shapeSavedQuote>[0] | null>('quote_get', { p_id: t.slice(6) });
      return q ? { quote: shapeSavedQuote(q) } : refuse('That request was not found.', 'not_found');
    }
    if (!TOKEN.test(t)) return refuse('That request was not found.', 'not_found');
    const [r, site, call] = await Promise.all([rpc<Parameters<typeof shapeRequest>[0] | null>('my_request', { p_token: t }), siteFacts(), callPage(t).catch(() => null)]);
    const talk = call?.call ? { heading: 'Your call', text: `We call you on ${call.call.when}.`, button: 'Move or cancel the call' } : r?.status !== 'closed' && call?.slots.length ? { heading: 'Would you rather talk?', text: `Pick a time and we call you. It takes about ${call.minutes} minutes.`, button: 'Pick a time for a call' } : null;
    return r ? { request: shapeRequest(r, { email: site.site_email, reply: site.reply_time_text }), talk } : refuse('That request was not found.', 'not_found');
  } },
  { method: 'POST', pattern: '/seller/request/:token/accept', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const t = c.params.token!;
    if (!TOKEN.test(t)) return refuse('That request was not found.', 'not_found');
    if (!(await allowed('seller', (await clientKey()).key, 40, '1 hour'))) return refuse('Too many tries from this connection. Wait a little, or call us.', 'rate');
    const r = await guard(() => rpc<{ token: string }>('accept_now', { p_lead_token: t }));
    return { sale_token: r.token };
  } },
  // a booked call (0176): the available times, then book, move or cancel. With a token it is the call of one lead
  ...['/seller/call', '/seller/call/:token'].map((pattern): Handler => ({ method: 'GET', pattern, auth: 'public', perMinute: 60, run: async (c) => {
    const p = await callPage(c.params.token ?? null);
    return p ? { ...p, days: slotDays(p.slots), slots: undefined } : refuse('That link does not work any more.', 'not_found');
  } })),
  { method: 'POST', pattern: '/seller/call', auth: 'public', perMinute: 20, write: true, run: async (c) => {
    const r = await submitCall((c.body && typeof c.body === 'object' ? c.body : {}) as Record<string, unknown>, true);
    if (!r.ok) return refuse(r.message);
    mailSoon();
    return { token: r.token ?? null };
  } },
  { method: 'GET', pattern: '/seller/partner/:token', auth: 'public', perMinute: 30, run: async (c) => {
    const t = c.params.token!;
    const p = TOKEN.test(t) ? await rpc<Parameters<typeof shapePartner>[0] | null>('partner_portal', { p_token: t }) : null;
    return p ? shapePartner(p, env.appUrl, t) : refuse('That page was not found.', 'not_found');
  } },
  { method: 'POST', pattern: '/seller/partner/:token', auth: 'public', perMinute: 10, write: true, run: async (c) => {
    const b = (c.body && typeof c.body === 'object' ? c.body : {}) as Record<string, unknown>, s = (k: string, n: number) => String(b[k] ?? '').trim().slice(0, n);
    const r = await partnerDo(c.params.token!, s('do', 10), { name: s('name', 120), title: s('title', 80), agree: b.agree === true, sha256: s('sha256', 64) });
    return r.ok ? { message: r.message } : refuse(r.message);
  } }
];
