import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// Seller passwords: kept only as a scrypt hash with its own salt. No imports from the app, so the unit tests use it too.
const kdf = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pw.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw: string): Promise<string> { const salt = randomBytes(16); return `scrypt$${salt.toString('base64url')}$${(await kdf(pw, salt)).toString('base64url')}`; }
export async function checkPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  const [alg, s, h] = (stored ?? '').split('$');
  // an unknown address takes as long as a wrong password
  const salt = alg === 'scrypt' && s ? Buffer.from(s, 'base64url') : Buffer.alloc(16), want = alg === 'scrypt' && h ? Buffer.from(h, 'base64url') : Buffer.alloc(64);
  if (pw.length > MAX_PASSWORD) return false;
  const got = await kdf(pw, salt);
  return alg === 'scrypt' && got.length === want.length && timingSafeEqual(got, want);
}
/** The longest password ever hashed: the hash is slow by design, so a longer one is refused before any work is done. */
export const MAX_PASSWORD = 200;
export const passwordProblem = (pw: string): string | null => (pw.length < 10 ? 'Use at least 10 characters.' : pw.length > MAX_PASSWORD ? 'That password is too long.' : /^(.)\1+$/.test(pw) || /^(password|1234567890|qwertyuiop)/i.test(pw) ? 'Choose a password that is harder to guess.' : null);
