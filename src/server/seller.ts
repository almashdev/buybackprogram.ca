import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { rpc } from './db';

export { checkPassword, hashPassword, passwordProblem } from '@/lib/password';

// Seller accounts. A password is kept only as a scrypt hash; a session is a random token whose SHA-256 is all the
// database holds, in a __Host- cookie (HTTPS only, this site only, not readable by scripts).
export interface Seller { id: string; email: string; name: string | null; first_name: string; has_password: boolean; terms_due: boolean }
const COOKIE = process.env.NODE_ENV === 'production' && process.env.APP_ENV !== 'ci' ? '__Host-bb_seller' : 'bb_seller';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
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
