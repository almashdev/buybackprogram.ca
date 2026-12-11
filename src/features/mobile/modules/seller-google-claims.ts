// Pure checks on a Google ID token's claims (no server or database import, so unit tests run them).
// The signature is checked in seller-google.ts; these are the rest of OpenID Connect 3.1.3.7.
export interface GoogleClaims { iss?: unknown; aud?: unknown; exp?: unknown; sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown }
export interface GoogleWho { sub: string; email: string; email_verified: boolean; name: string | null }
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** The person the token is about, or the reason it is not good enough. */
export function checkClaims(c: GoogleClaims, audiences: readonly string[], nowMs: number): { ok: true; who: GoogleWho } | { ok: false; why: 'issuer' | 'audience' | 'expired' | 'subject' | 'email' | 'unverified' } {
  if (typeof c.iss !== 'string' || !ISSUERS.includes(c.iss)) return { ok: false, why: 'issuer' };
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!audiences.length || !aud.some((a) => typeof a === 'string' && audiences.includes(a))) return { ok: false, why: 'audience' };
  if (typeof c.exp !== 'number' || c.exp * 1000 <= nowMs) return { ok: false, why: 'expired' };
  if (typeof c.sub !== 'string' || !c.sub) return { ok: false, why: 'subject' };
  const email = typeof c.email === 'string' ? c.email.trim().toLowerCase() : '';
  if (!email) return { ok: false, why: 'email' };
  if (c.email_verified !== true && c.email_verified !== 'true') return { ok: false, why: 'unverified' };
  return { ok: true, who: { sub: c.sub, email, email_verified: true, name: typeof c.name === 'string' ? c.name : null } };
}
/** The words the app shows for each reason. */
export const WHY: Record<string, string> = {
  issuer: 'Google did not confirm who you are. Try again.', audience: 'Google did not confirm who you are. Try again.', expired: 'The Google sign-in ran out. Try again.', subject: 'Google did not confirm who you are. Try again.',
  email: 'Google did not share an email address. Sign in with a link by email instead.', unverified: 'Your Google address is not verified. Sign in with a link by email instead.'
};
