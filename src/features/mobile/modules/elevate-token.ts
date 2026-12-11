// The short-lived token that lets the phone app move money out. Pure (the secret is passed in) so it is unit tested.
// A token is bound to one phone key, one staff member and one audience, and lasts five minutes. It is made only after the
// person passed the app's Face ID gate and typed their current authenticator code (see elevate-routes.ts).
import { createHmac, timingSafeEqual } from 'node:crypto';

export const ELEVATE_SECONDS = 5 * 60;
const AUDIENCE = 'money';
const MIN_SECRET = 32;
const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

/** A signed token for this key and person, or null when the secret is missing or too short (money out stays off). */
export function signElevation(keyId: string, staffId: string, secret: string, nowMs = Date.now()): string | null {
  if (secret.length < MIN_SECRET) return null;
  const body = Buffer.from(JSON.stringify({ k: keyId, s: staffId, a: AUDIENCE, e: Math.floor(nowMs / 1000) + ELEVATE_SECONDS })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** True only for an untampered, unexpired token made for exactly this key and person. */
export function checkElevation(token: string | null, keyId: string, staffId: string, secret: string, nowMs = Date.now()): boolean {
  if (!token || secret.length < MIN_SECRET || token.length > 600) return false;
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return false;
  const want = Buffer.from(sign(body, secret)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { k?: unknown; s?: unknown; a?: unknown; e?: unknown };
    return c.a === AUDIENCE && c.k === keyId && c.s === staffId && typeof c.e === 'number' && c.e > Math.floor(nowMs / 1000);
  } catch { return false; }
}
