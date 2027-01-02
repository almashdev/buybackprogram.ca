import { createCipheriv, createDecipheriv, createHmac } from 'node:crypto';

// The one-click unsubscribe link and the link to a person's choices carry their address, sealed (AES-256-GCM): nobody can guess one
// for someone else, and no address stands in a URL or a log. The same address always gives the same link.
const sealKey = (secret: string, what: string) => createHmac('sha256', secret || 'dev').update(what).digest();
export function sealAddress(secret: string, email: string): string {
  const e = email.toLowerCase(), iv = createHmac('sha256', sealKey(secret, 'mail-link-iv')).update(e).digest().subarray(0, 12);
  const c = createCipheriv('aes-256-gcm', sealKey(secret, 'mail-link'), iv);
  const body = Buffer.concat([c.update(e, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function openAddress(secret: string, token: string): string | null {
  const b = Buffer.from(token, 'base64url');
  if (b.length < 31) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', sealKey(secret, 'mail-link'), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const email = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    return /^[^@\s]+@[^@\s]+$/.test(email) ? email : null;
  } catch { return null; }
}
