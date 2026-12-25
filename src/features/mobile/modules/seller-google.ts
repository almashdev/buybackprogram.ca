import { customerSignInNotice } from '@almash/kit/customer-login';
import { almash, sellerOfAlmash } from '@/server/almash-login';
import 'server-only';
import { createPublicKey, verify } from 'node:crypto';
import { refusalMessage } from '@almash/kit/db';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';
import { MobileError, type Handler } from '../registry';
import { googleClientIds, session } from './seller-auth';
import { WHY, checkClaims } from './seller-google-claims';

// Sign in with Google from the app. The phone gets a Google ID token from the system sign-in sheet; this checks it
// (Google's signature, issuer, audience, expiry, verified address) and then does what the site's callback does:
// seller_oauth finds, links or makes the account. The answer is the same session token as the other sign-in routes.
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
type Jwk = { kid: string; kty: string; n: string; e: string };
let keys: { at: number; list: Jwk[] } = { at: 0, list: [] };
async function certs(force: boolean): Promise<Jwk[]> {
  if (!force && keys.list.length && Date.now() - keys.at < 3_600_000) return keys.list;
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`google certs ${r.status}`);
  const j = (await r.json()) as { keys?: Jwk[] };
  keys = { at: Date.now(), list: Array.isArray(j.keys) ? j.keys : [] };
  return keys.list;
}
/** The claims of an ID token whose RS256 signature matches one of Google's keys, else null. */
async function verified(idToken: string): Promise<Record<string, unknown> | null> {
  const [h, p, sig] = idToken.split('.');
  if (!h || !p || !sig || idToken.split('.').length !== 3) return null;
  let head: { alg?: string; kid?: string }, claims: Record<string, unknown>;
  try { head = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')); claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); } catch { return null; }
  if (head.alg !== 'RS256' || !head.kid) return null;
  let jwk = (await certs(false)).find((k) => k.kid === head.kid);
  if (!jwk) jwk = (await certs(true)).find((k) => k.kid === head.kid);
  if (!jwk || jwk.kty !== 'RSA') return null;
  const ok = verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' }), Buffer.from(sig, 'base64url'));
  return ok ? claims : null;
}
const bad = (m: string, code: 'refused' | 'rate' | 'bad_request' = 'refused'): never => { throw new MobileError(m, code, code === 'rate' ? 429 : 422); };

export const sellerGoogleHandlers: Handler[] = [
  { method: 'POST', pattern: '/seller/google', auth: 'public', perMinute: 20, run: async (c) => {
    const ids = googleClientIds();
    const m = await rpc<{ google: boolean }>('signin_methods').catch(() => ({ google: false }));
    if (!ids.length || !m.google) return bad('Sign in with Google is not turned on.');
    const t = (c.body as { id_token?: unknown } | null)?.id_token;
    if (typeof t !== 'string' || t.length < 20 || t.length > 4096) return bad('Sign-in with Google did not finish. Try again.', 'bad_request');
    const who = await clientKey();
    if (!(await allowed('seller_google', who.key, 20, '1 hour'))) return bad('Too many tries. Wait a little.', 'rate');
    let claims: Record<string, unknown> | null;
    try { claims = await verified(t); } catch { return bad('Google could not be reached. Try again.'); }
    if (!claims) return bad('Google did not confirm who you are. Try again.');
    const r = checkClaims(claims, ids, Date.now());
    if (!r.ok) return bad(WHY[r.why]!);
    let id: string;
    try { id = await rpc<string>('seller_oauth', { p: { provider: 'google', sub: r.who.sub, email: r.who.email, email_verified: String(r.who.email_verified), name: r.who.name } }); } catch (e) { return bad(refusalMessage(e)); }
    return session(id);
  } },
  // the Almash login (REQ-114): the app hands over the hub's one-time code and its own verifier
  { method: 'POST', pattern: '/seller/almash', auth: 'public', perMinute: 20, run: async (c) => {
    const who = await clientKey();
    if (!(await allowed('seller_google', who.key, 20, '1 hour'))) return bad('Too many tries. Wait a little.', 'rate');
    const p = await almash.finishApp((c.body ?? {}) as { code?: unknown; verifier?: unknown });
    if (!p) return bad(customerSignInNotice('expired')!);
    const r = await sellerOfAlmash(p.email);
    return r.ok ? session(r.id) : bad(customerSignInNotice(r.reason)!);
  } }
];
