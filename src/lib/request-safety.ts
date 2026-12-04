// Small request-safety rules shared by routes and actions, kept free of imports so the unit tests use them too.

/** The visitor's address for rate limits and audit keys. In production only the header our own proxy writes is
 *  trusted (Caddy sets CF-Connecting-IP from the real client address and overwrites whatever a visitor sent); the
 *  forwarded-for headers a visitor can type are read only on a developer's machine and in CI. */
export function clientIp(get: (name: string) => string | null | undefined, production: boolean): string | null {
  const cf = get('cf-connecting-ip')?.trim();
  if (cf) return cf.slice(0, 64);
  if (production) return null;
  return (get('x-real-ip') ?? get('x-forwarded-for')?.split(',')[0])?.trim().slice(0, 64) || null;
}

/** A key a visitor may name in a JSON object or a form: never one that reaches an object's prototype. */
export const safeKey = (k: string): boolean => !['__proto__', 'constructor', 'prototype'].includes(k);

/** An email address in the one form the database compares (NFKC, lower case), or '' when it is not an address. */
export function emailForm(v: unknown): string {
  if (typeof v !== 'string' || v.length > 254) return '';
  const e = v.normalize('NFKC').trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e) ? e : '';
}

/** Whether two secrets are equal, in time that does not depend on where they differ. */
export function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** REQ-165 (the reference brand 54b54084): the reason a provider gave for a refused sign-in, as kept in site errors: no address, no
 *  long token, one line, at most 400 characters. */
export function refusalText(reason: string): string {
  return reason.replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/[A-Za-z0-9_-]{24,}/g, '[token]').replace(/\s+/g, ' ').trim().slice(0, 400);
}
