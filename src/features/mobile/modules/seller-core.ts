// Seller part of the native app API: pure helpers (no server or database import, so unit tests run them).
import { amountText } from '@almash/kit/native-app/typing';
import { createHash, randomBytes } from 'node:crypto';
import { emailForm } from '../../../lib/request-safety.ts';
import { longDate, longWhen } from '../../../lib/dates.ts';
export { emailForm, longDate, longWhen };

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** The session token the database knows by its SHA-256, as on the site: 43 characters of base64url. */
export const newRaw = () => randomBytes(32).toString('base64url');
export const appToken = (raw: string) => `bbs_${raw}`;
export const RAW = /^[A-Za-z0-9_-]{40,60}$/;
/** The raw session token from "Authorization: Bearer bbs_<raw>", else null. */
export function bearerRaw(h: string | null | undefined): string | null { const m = /^Bearer bbs_([A-Za-z0-9_-]{40,60})$/.exec((h ?? '').slice(0, 80)); return m ? m[1]! : null; }
export const TOKEN = /^[0-9a-f]{32,80}$/;
export const UUID = /^[0-9a-f-]{36}$/;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
export const str = (v: unknown, n = 300): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
export const dollars = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `$${Math.round(cents / 100).toLocaleString('en-CA')}`);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The seller as the session lookup gives it, plus the hash of the session in use (so sign-out can close it). */
export interface SellerFull { id: string; email: string; name: string | null; first_name: string; has_password: boolean; terms_due: boolean; session: string }

export const STATUS: Record<string, string> = { offered: 'Offer waiting for you', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'Received', inspected: 'Inspected, payout on its way', final_offer_sent: 'Final offer waiting for you',
  final_offer_accepted: 'Payout on its way', paid_out: 'Paid', closed: 'Paid', declined: 'Declined', expired: 'Offer expired', return_due: 'Being sent back', returned: 'Sent back', cancelled: 'Cancelled', requested: 'Being prepared' };

// ---- readers: the same fields the site's server actions read ----
export function readSignIn(b: unknown): { email: string; password: string } { const o = obj(b); return { email: emailForm(str(o.email, 254)), password: typeof o.password === 'string' ? o.password : '' }; }
export const readEmail = (b: unknown): string => emailForm(str(obj(b).email, 254));
export const readPurpose = (b: unknown): 'sign_in' | 'reset' => (obj(b).purpose === 'reset' ? 'reset' : 'sign_in');
export function readLinkUse(b: unknown): { token: string; purpose: 'sign_in' | 'reset' | 'set_password'; password: string } | null {
  const o = obj(b); const token = str(o.token, 80) ?? ''; const purpose = String(o.purpose);
  if (!TOKEN.test(token) || !['sign_in', 'reset', 'set_password'].includes(purpose)) return null;
  return { token, purpose: purpose as 'sign_in' | 'reset' | 'set_password', password: typeof o.password === 'string' ? o.password : '' };
}
/** The link page's purpose from the "p" in the emailed link: in, reset or set. */
export const PURPOSE: Record<string, 'sign_in' | 'reset' | 'set_password'> = { in: 'sign_in', reset: 'reset', set: 'set_password' };
export const linkPurpose = (p: string | null | undefined) => PURPOSE[p ?? 'in'] ?? 'sign_in';

export const ACTIONS = ['accept', 'sign_again', 'decline', 'final_accept', 'final_decline', 'message', 'tip', 'test_start', 'ready', 'cancel'] as const;
export type Action = (typeof ACTIONS)[number];
/** The parameters the site's sellerAct builds for the database function seller_act, from the app's JSON body. */
export function readAct(body: unknown, who: { key: string | null; ua: string | null }): { ok: true; action: Action; p: Record<string, unknown> } | { ok: false; message: string } {
  const o = obj(body); const action = String(o.action);
  if (!(ACTIONS as readonly string[]).includes(action)) return { ok: false, message: 'That action is not available.' };
  const a = obj(o.address), d = obj(o.declares);
  const p: Record<string, unknown> = action === 'accept' || action === 'sign_again' ? {
    name: str(o.name, 120), signer_title: str(o.signer_title, 80), email: str(o.email, 200), route: str(o.route, 10), payout_method: str(o.payout_method, 20), payout_detail: str(o.payout_detail, 200),
    address: { line1: str(a.line1, 120), line2: str(a.line2, 80), city: str(a.city, 80), province: str(a.province, 2), postal: str(a.postal, 8) },
    declares: { owner: d.owner === true, not_stolen: d.not_stolen === true, signed_out: d.signed_out === true, truthful: d.truthful === true },
    ip_key: who.key, ua: who.ua
  } : action === 'final_accept' ? { name: str(o.name, 120), declares: { seen: d.seen === true }, ip_key: who.key, ua: who.ua }
    : action === 'test_start' ? { n: Number(str(String(o.n ?? ''), 2) ?? 1) || 1 }
    : action === 'ready' ? { key: str(o.key, 20), on: o.on === true }
    : action === 'cancel' ? { have_it: o.have_it === true, reason: str(o.reason, 300) }
    : action === 'decline' ? { reason: str(o.reason) } : action === 'message' ? { body: str(o.body, 4000) }
    : action === 'tip' ? { cents: str(o.dollars, 12) ? Math.round(Number(amountText(str(o.dollars, 12)!)) * 100) : Number(str(String(o.cents ?? ''), 12)) } : {};
  return { ok: true, action: action as Action, p };
}
export const ACT_DONE: Record<Action, string> = { message: 'Sent. We reply by email.', accept: 'Signed. Thank you.', sign_again: 'Signed. Thank you.', tip: 'Thank you. The team will see it.', test_start: 'Your test code is ready.', final_accept: 'Signed. Thank you.', decline: 'Saved.', final_decline: 'Saved.', ready: 'Saved.', cancel: 'Your sale is cancelled.' };

export function readProfile(b: unknown) { const o = obj(b); return { payout_method: str(o.payout_method, 20), payout_detail: str(o.payout_detail, 200), phone: str(o.phone, 20) }; }
export const readName = (b: unknown): string => str(obj(b).name, 120) ?? '';
/** What the seller reads after a new name is saved (website and app). */
export const nameSaved = (idAgain: boolean) => (idAgain ? 'Saved. We look at your ID again with this name before we pay you.' : 'Saved.');
export function readBank(b: unknown): { ok: true; digits: string; holder: string; institution_no: string; transit_no: string } | { ok: false; message: string } {
  const o = obj(b); const digits = (str(o.account_no, 30) ?? '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 12) return { ok: false, message: 'Type the account number (7 to 12 digits).' };
  return { ok: true, digits, holder: str(o.holder, 120) ?? '', institution_no: str(o.institution_no, 3) ?? '', transit_no: str(o.transit_no, 5) ?? '' };
}
export const readPassword = (b: unknown): string => { const v = obj(b).password; return typeof v === 'string' ? v : ''; };
export const readDeleteWord = (b: unknown): boolean => String(obj(b).confirm ?? '').trim().toLowerCase() === 'delete';
export function readBirthday(b: unknown): { ok: true; md: string } | { ok: false; message: string } {
  const o = obj(b); const m = str(o.month, 2) ?? '', d = (str(o.day, 2) ?? '').padStart(2, '0');
  if (!/^(0[1-9]|1[0-2])$/.test(m) || !/^(0[1-9]|[12][0-9]|3[01])$/.test(d)) return { ok: false, message: 'Choose the month and type the day.' };
  // a birthday is saved once, so a day the month does not have must stop here (2024: a leap year, so February 29 is a birthday)
  if (Number(d) > new Date(Date.UTC(2024, Number(m), 0)).getUTCDate()) return { ok: false, message: 'That month does not have that day. Check the day.' };
  return { ok: true, md: `${m}-${d}` };
}
export function readReview(b: unknown): { ok: true; rating: number; body: string } | { ok: false; message: string } {
  const o = obj(b); const rating = Number(o.rating);
  if (!(rating >= 1 && rating <= 5)) return { ok: false, message: 'Choose a rating from 1 to 5 stars.' };
  return { ok: true, rating, body: String(o.body ?? '') };
}
export const readPhoneCode = (b: unknown): { phone: string; code: string } => { const o = obj(b); return { phone: str(o.phone, 24) ?? '', code: (str(o.code, 12) ?? '').replace(/\D/g, '') }; };
