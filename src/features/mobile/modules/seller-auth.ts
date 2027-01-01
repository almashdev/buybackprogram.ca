import { almashReady } from '@/server/almash-login';
import 'server-only';
import { after } from 'next/server';
import { e164 } from '@almash/kit/comms';
import { env } from '@/lib/env';
import { MAX_PASSWORD } from '@/lib/password';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';
import { runMail } from '@/server/mail';
import { runTexts } from '@/server/texts';
import { checkPassword, hashPassword, passwordProblem } from '@/server/seller';
import { MobileError, type Ctx, type Handler } from '../registry';
import { RAW, appToken, bearerRaw, linkPurpose, newRaw, readEmail, readLinkUse, readPassword, readPhoneCode, readPurpose, readSignIn, sha, type SellerFull } from './seller-core';

const mailSoon = () => after(() => runMail().catch(() => undefined));
const bad = (m: string, code: 'refused' | 'rate' | 'bad_request' | 'not_found' = 'refused'): never => { throw new MobileError(m, code, code === 'rate' ? 429 : code === 'not_found' ? 404 : 422); };

/** The signed-in seller for an app request ("Authorization: Bearer bbs_..."), or null. No cookie is read. */
export const sellerFromRequest = (req: Request): Promise<Ctx['seller']> => sellerFrom(req.headers.get('authorization'));
export async function sellerFrom(authorization: string | null): Promise<Ctx['seller']> {
  const raw = bearerRaw(authorization);
  if (!raw || !RAW.test(raw)) return null;
  const hash = sha(raw);
  const s = await rpc<{ id: string; email: string; name: string | null; first_name: string; has_password: boolean; terms_due: boolean } | null>('seller_session_get', { p_token_hash: hash });
  if (!s) return null;
  const full: SellerFull = { id: s.id, email: s.email, name: s.name, first_name: s.first_name, has_password: s.has_password, terms_due: s.terms_due, session: hash };
  return full;
}
/** The extra fields sellerFromRequest keeps on the seller. */
export const full = (c: Ctx): SellerFull => c.seller as SellerFull;

/** Open a session as the site does and hand the app its raw token once, as "bbs_" and the token. */
export async function openAppSession(sellerId: string): Promise<string> {
  const raw = newRaw(); const who = await clientKey();
  await rpc('seller_session_open', { p_seller: sellerId, p_token_hash: sha(raw), p_ua: `BuyBack app ${who.ua ?? ''}`.slice(0, 200) });
  return appToken(raw);
}
/** The Google client ids the app signs in with (iPhone and Android); none set means Google sign-in is not turned on. */
export const googleClientIds = (): string[] => [env.raw('GOOGLE_IOS_CLIENT_ID'), env.raw('GOOGLE_ANDROID_CLIENT_ID')].filter(Boolean);
/** The sign-in answer every way of signing in gives: a new app session token. */
export const session = async (id: string) => ({ token: await openAppSession(id) });

export const sellerAuthHandlers: Handler[] = [
  { method: 'GET', pattern: '/seller/methods', auth: 'public', perMinute: 30, run: async () => {
    const m = await rpc<{ google: boolean; phone: boolean; almash: boolean }>('signin_methods').catch(() => ({ google: false, phone: false, almash: false }));
    // Google shows only when the site has it on and the app's client ids are set on the server.
    return { phone: m.phone, google: m.google && googleClientIds().length > 0, almash: m.almash && almashReady() };
  } },
  // Same checks and limits as the site's signIn action.
  { method: 'POST', pattern: '/seller/sign-in', auth: 'public', perMinute: 20, run: async (c) => {
    const { email, password } = readSignIn(c.body);
    const who = await clientKey();
    if (!(await allowed('seller_sign_in', who.key, 10, '15 minutes')) || !(await allowed('seller_sign_in_to', email, 10, '15 minutes'))) return bad('Too many tries. Wait 15 minutes, or use the emailed sign-in link.', 'rate');
    const a = email && password.length <= MAX_PASSWORD ? await rpc<{ id: string; password_hash: string | null } | null>('seller_auth', { p_email: email }) : null;
    if (!(await checkPassword(password, a?.password_hash)) || !a) return bad('That email address and password do not match. You can also get a sign-in link by email.');
    return session(a.id);
  } },
  { method: 'POST', pattern: '/seller/link/request', auth: 'public', perMinute: 10, run: async (c) => {
    const email = readEmail(c.body);
    if (!email) return bad('Enter your email address.', 'bad_request');
    const who = await clientKey();
    if (!(await allowed('seller_link', who.key, 5, '1 hour')) || !(await allowed('seller_link_to', email, 3, '1 hour'))) return bad('A link was sent a moment ago. Check your inbox, or try again in an hour.', 'rate');
    await rpc('seller_link_request', { p_email: email, p_purpose: readPurpose(c.body) });
    mailSoon();
    return { message: 'If that address has an account, a link is on its way. It works for 30 minutes.' };
  } },
  // The page an emailed link opens: nothing is used up until the button is pressed.
  { method: 'GET', pattern: '/seller/link/:token', auth: 'public', perMinute: 30, run: async (c) => {
    const purpose = linkPurpose(c.query.get('p')); const token = c.params.token!;
    const good = /^[0-9a-f]{32,80}$/.test(token) && (await rpc<boolean>('seller_link_peek', { p_token: token, p_purpose: purpose }));
    const title = purpose === 'sign_in' ? 'Sign in' : purpose === 'reset' ? 'Choose a new password' : 'Set up your account';
    return { valid: !!good, purpose, title, button: purpose === 'sign_in' ? 'Sign me in' : 'Save and sign in', text: purpose === 'sign_in' ? 'Press the button to open your account.' : null, bad: 'This link has been used or has run out. Links work once, for a short time.' };
  } },
  { method: 'POST', pattern: '/seller/link/verify', auth: 'public', perMinute: 20, run: async (c) => {
    const u = readLinkUse(c.body);
    if (!u) return bad('That link is not valid.');
    const who = await clientKey();
    if (!(await allowed('seller_link_use', who.key, 20, '1 hour'))) return bad('Too many tries. Wait a little.', 'rate');
    let hash: string | null = null;
    if (u.purpose !== 'sign_in') { const problem = passwordProblem(u.password); if (problem) return bad(problem); hash = await hashPassword(u.password); }
    const id = await rpc<string | null>('seller_link_use', { p_token: u.token, p_purpose: u.purpose });
    if (!id) return bad('That link has been used or has run out. Ask for a new one.');
    if (hash) { await rpc('seller_password_set', { p_seller: id, p_hash: hash, p_notice: u.purpose === 'reset' }); mailSoon(); }
    return session(id);
  } },
  // Text code sign-in: only when the site has it on (signin_methods).
  { method: 'POST', pattern: '/seller/phone/start', auth: 'public', perMinute: 10, run: async (c) => {
    const m = await rpc<{ phone: boolean }>('signin_methods').catch(() => ({ phone: false }));
    if (!m.phone) return bad('Sign in with a text code is not on.');
    const phone = e164(readPhoneCode(c.body).phone);
    if (!phone) return bad('Enter the mobile number on your account, with the area code.', 'bad_request');
    const who = await clientKey();
    if (!(await allowed('seller_code', who.key, 6, '1 hour'))) return bad('Too many codes from this connection. Wait an hour, or use your email address.', 'rate');
    const { randomInt } = await import('node:crypto');
    await rpc('phone_code_start', { p_phone: phone, p_code: String(randomInt(0, 1_000_000)).padStart(6, '0') });
    after(() => runTexts().catch(() => undefined));
    return { message: 'If that number is on an account, a code is on its way. Enter it below.' };
  } },
  { method: 'POST', pattern: '/seller/phone/verify', auth: 'public', perMinute: 20, run: async (c) => {
    const r = readPhoneCode(c.body); const phone = e164(r.phone);
    if (!phone || r.code.length !== 6) return bad('Enter your mobile number and the six digits from the text.', 'bad_request');
    const who = await clientKey();
    if (!(await allowed('seller_code_try', who.key, 20, '1 hour')) || !(await allowed('seller_code_try_to', phone, 10, '1 hour'))) return bad('Too many tries. Wait a little, or use your email address.', 'rate');
    const id = await rpc<string | null>('phone_code_verify', { p_phone: phone, p_code: r.code });
    if (!id) return bad('That code is not right. Check the text and try again.');
    return session(id);
  } },
  // Closes the session this request came with.
  { method: 'POST', pattern: '/seller/sign-out', auth: 'seller', perMinute: 20, run: async (c) => { await rpc('seller_session_close', { p_token_hash: full(c).session }); return { ok: true }; } },
  { method: 'GET', pattern: '/seller/me', auth: 'seller', perMinute: 60, run: async (c) => {
    const s = full(c);
    const n = await rpc<{ unread: number }>('seller_notices', { p_seller: s.id, p_limit: 1 }).catch(() => ({ unread: 0 }));
    return { name: s.name, first_name: s.first_name, email: s.email, has_password: s.has_password, terms_due: s.terms_due, unread: n.unread };
  } },
  // Choose or change the password: the other sessions are closed by the database, and this phone gets a new one, as on the site.
  { method: 'POST', pattern: '/seller/password', auth: 'seller', perMinute: 10, write: true, run: async (c) => {
    const pw = readPassword(c.body); const problem = passwordProblem(pw);
    if (problem) return bad(problem);
    await rpc('seller_password_set', { p_seller: c.seller!.id, p_hash: await hashPassword(pw), p_notice: true });
    mailSoon();
    return { ...(await session(c.seller!.id)), message: 'Password changed. Other devices were signed out.' };
  } }
];
