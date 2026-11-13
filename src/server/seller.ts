import 'server-only';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { rpc } from './db';

// Seller accounts. A password is kept only as a scrypt hash; a session is a random token whose SHA-256 is all the
// database holds, in a __Host- cookie (HTTPS only, this site only, not readable by scripts).
export interface Seller { id: string; email: string; name: string | null; first_name: string; has_password: boolean; terms_due: boolean }
const COOKIE = process.env.NODE_ENV === 'production' && process.env.APP_ENV !== 'ci' ? '__Host-bb_seller' : 'bb_seller';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const kdf = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pw.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw: string): Promise<string> { const salt = randomBytes(16); return `scrypt$${salt.toString('base64url')}$${(await kdf(pw, salt)).toString('base64url')}`; }
export async function checkPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  const [alg, s, h] = (stored ?? '').split('$');
  // an unknown address takes as long as a wrong password
  const salt = alg === 'scrypt' && s ? Buffer.from(s, 'base64url') : Buffer.alloc(16), want = alg === 'scrypt' && h ? Buffer.from(h, 'base64url') : Buffer.alloc(64);
  const got = await kdf(pw, salt);
  return alg === 'scrypt' && got.length === want.length && timingSafeEqual(got, want);
}
export const passwordProblem = (pw: string): string | null => (pw.length < 10 ? 'Use at least 10 characters.' : pw.length > 200 ? 'That password is too long.' : /^(.)\1+$/.test(pw) || /^(password|1234567890|qwertyuiop)/i.test(pw) ? 'Choose a password that is harder to guess.' : null);

export const getSeller = cache(async (): Promise<Seller | null> => {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw || !/^[A-Za-z0-9_-]{40,60}$/.test(raw)) return null;
  return (await rpc<Seller | null>('seller_session_get', { p_token_hash: sha(raw) })) ?? null;
});
export async function requireSeller(next = '/account'): Promise<Seller> {
  const s = await getSeller();
  if (!s) redirect(`/account/sign-in?next=${encodeURIComponent(next)}`);
  return s;
}
export async function openSellerSession(sellerId: string, ua: string | null): Promise<void> {
  const raw = randomBytes(32).toString('base64url');
  await rpc('seller_session_open', { p_seller: sellerId, p_token_hash: sha(raw), p_ua: ua ?? '' });
  (await cookies()).set(COOKIE, raw, { httpOnly: true, secure: COOKIE.startsWith('__Host-'), sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
export async function closeSellerSession(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (raw) await rpc('seller_session_close', { p_token_hash: sha(raw) });
  jar.delete(COOKIE);
}
