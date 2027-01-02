'use server';
import { amountText } from '@almash/kit/native-app/typing';
import { randomInt } from 'node:crypto';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { refusalMessage } from '@almash/kit/db';
import { e164 } from '@almash/kit/comms';
import { encryptField, fieldKeysFromEnv, last4, safeNext } from '@almash/kit/security';
import { emailForm } from '@/lib/request-safety';
import { nameSaved, readBirthday } from '@/features/mobile/modules/seller-core';
import { MAX_PASSWORD } from '@/lib/password';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';
import { runMail } from '@/server/mail';
import { runTexts } from '@/server/texts';
import { checkPassword, closeSellerSession, getSeller, hashPassword, openSellerSession, passwordProblem } from '@/server/seller';

export interface SellerState { ok: boolean; message: string }
const TOKEN = /^[0-9a-f]{32,80}$/, UUID = /^[0-9a-f-]{36}$/;
const str = (f: FormData, k: string, n = 300) => { const v = f.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null; };
const mailSoon = () => after(() => runMail().catch(() => undefined));

// Everything a seller does to a sale: accept and sign, decline, answer the final offer, write to us. The sale is found
// from the private link or from the signed-in seller; the database checks it again and holds every rule.
export async function sellerAct(_prev: SellerState, f: FormData): Promise<SellerState> {
  const action = String(f.get('_action'));
  if (!['accept', 'sign_again', 'decline', 'final_accept', 'final_decline', 'message', 'tip', 'test_start', 'ready', 'cancel'].includes(action)) return { ok: false, message: 'That action is not available.' };
  const token = str(f, '_token', 80), id = str(f, '_id', 36);
  const seller = token ? null : await getSeller();
  if (token ? !TOKEN.test(token) : !seller || !id || !UUID.test(id)) return { ok: false, message: 'That sale was not found.' };
  const who = await clientKey();
  if (!(await allowed('seller', who.key, 40, '1 hour'))) return { ok: false, message: 'Too many tries from this connection. Wait a little, or call us.' };
  const p: Record<string, unknown> = action === 'accept' || action === 'sign_again' ? {
    name: str(f, 'name', 120), signer_title: str(f, 'signer_title', 80), email: str(f, 'email', 200), route: str(f, 'route', 10), payout_method: str(f, 'payout_method', 20), payout_detail: str(f, 'payout_detail', 200),
    address: { line1: str(f, 'line1', 120), line2: str(f, 'line2', 80), city: str(f, 'city', 80), province: str(f, 'province', 2), postal: str(f, 'postal', 8) },
    declares: { owner: f.get('d_owner') === 'on', not_stolen: f.get('d_not_stolen') === 'on', signed_out: f.get('d_signed_out') === 'on', truthful: f.get('d_truthful') === 'on' },
    ip_key: who.key, ua: who.ua
  } : action === 'final_accept' ? { name: str(f, 'name', 120), declares: { seen: f.get('d_seen') === 'on' }, ip_key: who.key, ua: who.ua }
    : action === 'test_start' ? { n: Number(str(f, 'n', 2) ?? 1) || 1 }
    : action === 'ready' ? { key: str(f, 'key', 20), on: f.get('on') === 'true' }
    : action === 'cancel' ? { have_it: f.get('have_it') === 'on', reason: str(f, 'reason', 300) }
    : action === 'decline' ? { reason: str(f, 'reason') } : action === 'message' ? { body: str(f, 'body', 4000) }
    : action === 'tip' ? { cents: str(f, 'dollars', 12) ? Math.round(Number(amountText(str(f, 'dollars', 12)!)) * 100) : Number(str(f, 'cents', 12)) } : {};
  try { await rpc('seller_act', { p_token: token, p_seller: seller?.id ?? null, p_id: token ? null : id, p_action: action, p }); }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
  if (action !== 'ready') mailSoon();
  revalidatePath('/sale', 'layout'); revalidatePath('/account', 'layout');
  return { ok: true, message: action === 'message' ? 'Sent. We reply by email.' : action === 'accept' || action === 'sign_again' ? 'Signed. Thank you.' : action === 'tip' ? 'Thank you. The team will see it.' : action === 'cancel' ? 'Your sale is cancelled.' : action === 'test_start' ? 'Your test code is ready.' : action === 'final_accept' ? 'Signed. Thank you.' : 'Saved.' };
}

/** Accept a valid quote at once from the request page: makes the offer and opens the signing page. */
export async function acceptNow(_prev: SellerState, f: FormData): Promise<SellerState> {
  const token = str(f, '_token', 80);
  if (!token || !TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (!(await allowed('seller', (await clientKey()).key, 40, '1 hour'))) return { ok: false, message: 'Too many tries from this connection. Wait a little, or call us.' };
  let to: string;
  try { to = (await rpc<{ token: string }>('accept_now', { p_lead_token: token })).token; } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  redirect(`/sale/${to}`);
}

/** Turn off one price alert from the account. The database checks that it is this seller's. */
export async function stopWatch(_prev: SellerState, f: FormData): Promise<SellerState> {
  const seller = await getSeller(), id = str(f, 'watch', 36);
  if (!seller || !id || !UUID.test(id)) return { ok: false, message: 'That price alert was not found.' };
  try { await rpc('seller_price_watch_stop', { p_seller: seller.id, p_id: id }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/account');
  return { ok: true, message: 'Stopped.' };
}

export async function signIn(_prev: SellerState, f: FormData): Promise<SellerState> {
  const email = emailForm(str(f, 'email', 254)), pw = typeof f.get('password') === 'string' ? String(f.get('password')) : '';
  const who = await clientKey();
  if (!(await allowed('seller_sign_in', who.key, 10, '15 minutes')) || !(await allowed('seller_sign_in_to', email, 10, '15 minutes'))) return { ok: false, message: 'Too many tries. Wait 15 minutes, or use the emailed sign-in link.' };
  // a password longer than any we accept is never hashed (the hash is slow by design, so length is capped first)
  const a = email && pw.length <= MAX_PASSWORD ? await rpc<{ id: string; password_hash: string | null } | null>('seller_auth', { p_email: email }) : null;
  if (!(await checkPassword(pw, a?.password_hash)) || !a) return { ok: false, message: 'That email address and password do not match. You can also get a sign-in link by email.' };
  await openSellerSession(a.id, who.ua);
  redirect(safeNext(str(f, 'next', 200), '/account'));
}
/** "Email me a sign-in link" and "I forgot my password". The answer is the same whether or not the address has an account. */
export async function requestLink(_prev: SellerState, f: FormData): Promise<SellerState> {
  const email = emailForm(str(f, 'email', 254));
  if (!email) return { ok: false, message: 'Enter your email address.' };
  const who = await clientKey();
  if (!(await allowed('seller_link', who.key, 5, '1 hour')) || !(await allowed('seller_link_to', email, 3, '1 hour'))) return { ok: false, message: 'A link was sent a moment ago. Check your inbox, or try again in an hour.' };
  await rpc('seller_link_request', { p_email: email, p_purpose: f.get('purpose') === 'reset' ? 'reset' : 'sign_in' });
  mailSoon();
  return { ok: true, message: 'If that address has an account, a link is on its way. It works for 30 minutes.' };
}
/** The emailed link: sign in, or choose a password first (new account, reset). */
export async function openLink(_prev: SellerState, f: FormData): Promise<SellerState> {
  const token = str(f, '_token', 80) ?? '', purpose = String(f.get('_purpose'));
  if (!TOKEN.test(token) || !['sign_in', 'reset', 'set_password'].includes(purpose)) return { ok: false, message: 'That link is not valid.' };
  const who = await clientKey();
  if (!(await allowed('seller_link_use', who.key, 20, '1 hour'))) return { ok: false, message: 'Too many tries. Wait a little.' };
  let hash: string | null = null;
  if (purpose !== 'sign_in') {
    const pw = typeof f.get('password') === 'string' ? String(f.get('password')) : '';
    const problem = passwordProblem(pw);
    if (problem) return { ok: false, message: problem };
    hash = await hashPassword(pw);
  }
  const id = await rpc<string | null>('seller_link_use', { p_token: token, p_purpose: purpose });
  if (!id) return { ok: false, message: 'That link has been used or has run out. Ask for a new one.' };
  if (hash) { await rpc('seller_password_set', { p_seller: id, p_hash: hash, p_notice: purpose === 'reset' }); mailSoon(); }
  await openSellerSession(id, who.ua);
  redirect('/account');
}
export async function signOut(): Promise<void> { await closeSellerSession(); redirect('/account/sign-in'); }
export async function saveProfile(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  try { await rpc('seller_profile_save', { p_seller: s.id, p: { payout_method: str(f, 'payout_method', 20), payout_detail: str(f, 'payout_detail', 200), phone: str(f, 'phone', 20) } }); }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
  mailSoon(); revalidatePath('/account', 'layout');
  return { ok: true, message: 'Saved.' };
}
/** The name on the account (0179). The database keeps the old one, looks at the ID again and starts a prepared payout over. */
export async function saveName(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  if (!(await allowed('seller_name', s.id, 5, '1 day'))) return { ok: false, message: 'You changed your name a few times today. Try again tomorrow, or write to us.' };
  let r: { id_again: boolean };
  try { r = await rpc('seller_name_save', { p_seller: s.id, p_name: str(f, 'name', 120) ?? '' }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  mailSoon(); revalidatePath('/account', 'layout');
  return { ok: true, message: nameSaved(r.id_again) };
}
/** Direct deposit (0077): the account number is encrypted here before it reaches the database; only its last four digits
 *  are shown again. An Admin verifies it by phone before Airwallex pays it. */
export async function saveBank(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  if (!(await allowed('seller_bank', s.id, 10, '1 hour'))) return { ok: false, message: 'Too many tries. Wait an hour, or call us.' };
  const digits = (str(f, 'account_no', 30) ?? '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 12) return { ok: false, message: 'Type the account number (7 to 12 digits).' };
  let enc: string;
  try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { return { ok: false, message: 'Bank details cannot be saved right now. Choose another way to be paid, or try again later.' }; }
  try {
    await rpc('seller_bank_save', { p_seller: s.id, p: { account_holder: str(f, 'holder', 120) ?? '', institution_no: str(f, 'institution_no', 3) ?? '', transit_no: str(f, 'transit_no', 5) ?? '', account_no: enc, account_last4: last4(digits) } });
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  mailSoon(); revalidatePath('/account', 'layout');
  return { ok: true, message: 'Saved. We will call you to confirm it before we pay to it.' };
}
export async function changePassword(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  const pw = typeof f.get('password') === 'string' ? String(f.get('password')) : '';
  const problem = passwordProblem(pw);
  if (problem) return { ok: false, message: problem };
  const ua = (await headers()).get('user-agent');
  await rpc('seller_password_set', { p_seller: s.id, p_hash: await hashPassword(pw), p_notice: true });
  await openSellerSession(s.id, ua); mailSoon();
  return { ok: true, message: 'Password changed. Other devices were signed out.' };
}
export async function acceptTerms(): Promise<void> { const s = await getSeller(); if (s) await rpc('seller_terms_accept', { p_seller: s.id }); revalidatePath('/account', 'layout'); }
export async function deleteAccount(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  if (String(f.get('confirm') ?? '').trim().toLowerCase() !== 'delete') return { ok: false, message: 'Type the word delete to confirm.' };
  try { await rpc('seller_delete', { p_seller: s.id }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  await closeSellerSession(); mailSoon();
  redirect('/?account=deleted');
}

/** Sign-in by text: a six-digit code to the mobile on the account. The answer is the same whether or not the number has one. */
export async function phoneCodeStart(_prev: SellerState, f: FormData): Promise<SellerState> {
  const phone = e164(str(f, 'phone', 24) ?? '');
  if (!phone) return { ok: false, message: 'Enter the mobile number on your account, with the area code.' };
  const who = await clientKey();
  if (!(await allowed('seller_code', who.key, 6, '1 hour'))) return { ok: false, message: 'Too many codes from this connection. Wait an hour, or use your email address.' };
  try { await rpc('phone_code_start', { p_phone: phone, p_code: String(randomInt(0, 1_000_000)).padStart(6, '0') }); }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
  after(() => runTexts().catch(() => undefined));
  return { ok: true, message: 'If that number is on an account, a code is on its way. Enter it below.' };
}
export async function phoneCodeVerify(_prev: SellerState, f: FormData): Promise<SellerState> {
  const phone = e164(str(f, 'phone', 24) ?? ''), code = (str(f, 'code', 12) ?? '').replace(/\D/g, '');
  if (!phone || code.length !== 6) return { ok: false, message: 'Enter your mobile number and the six digits from the text.' };
  const who = await clientKey();
  // limited per connection and per number: a code is six digits, so guesses are counted wherever they come from
  if (!(await allowed('seller_code_try', who.key, 20, '1 hour')) || !(await allowed('seller_code_try_to', phone, 10, '1 hour'))) return { ok: false, message: 'Too many tries. Wait a little, or use your email address.' };
  let id: string | null;
  try { id = await rpc<string | null>('phone_code_verify', { p_phone: phone, p_code: code }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  if (!id) return { ok: false, message: 'That code is not right. Check the text and try again.' };
  await openSellerSession(id, who.ua);
  redirect(safeNext(str(f, 'next', 200), '/account'));
}

/** Rewards: the month and day of the seller's birthday, saved once (the database refuses a change). */
export async function birthdaySave(_prev: SellerState, f: FormData): Promise<SellerState> {
  const s = await getSeller();
  if (!s) return { ok: false, message: 'Sign in again.' };
  const b = readBirthday({ month: f.get('month'), day: f.get('day') });
  if (!b.ok) return b;
  try { await rpc('seller_birthday_set', { p_seller: s.id, p_md: b.md }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/account/rewards');
  return { ok: true, message: 'Saved. Thank you.' };
}
