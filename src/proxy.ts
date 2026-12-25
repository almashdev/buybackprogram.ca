import { NextResponse, type NextRequest } from 'next/server';
import { applyCheck, clearCookieHeader, cookieName, open, seal, setCookieHeader, standing, type CheckReply } from '@almash/kit/sso';
import { signRequest } from '@almash/kit/internal';
import { applySecurity, createShield, crossSiteRefusal, crossSiteWriteRefused, shieldResponse } from '@almash/kit/security';
import { goneResponse, modelSlugOf, retiredModelPage } from '@/server/gone';

// Before every page and route: the nonce CSP and security headers, the cross-site write guard (webhooks and the
// internal API are signed and check their own signature), and the bot shield (crawlers get no portal pages).
const shield = createShield({ portalSegments: ['admin', 'staff', 'sso', 'sign-in', 'my-request', 'sale', 'test', 'account', 'files', 'unsubscribe', 'oauth'], queryViewPattern: /^\/(sell|worth|business|sell-[a-z]+(?:-[a-z]+)?)\// }).shield;
const dev = process.env.NODE_ENV !== 'production';
// the same rules as server/page-store.mjs (PROGRAMMATIC, SESSION_COOKIE); its unit test keeps them equal
const PROGRAMMATIC = /^\/(sell|worth|business|sell-[a-z]+(?:-[a-z]+)?)\/[a-z0-9][a-z0-9/-]{0,200}$/;
const SESSION_COOKIE = /(?:^|;\s*)(?:__Host-)?(?:bb_seller|buyback_staff|bb_break_glass)=/;

// The hub is asked every five minutes whether a staff session still stands (suspended, role changed). While the hub
// cannot be reached the session keeps working for 30 minutes, then ends. The database check for a revoked session
// or a suspended person runs on every request in src/server/staff.ts.
const E = (k: string) => (process.env[k] ?? '').trim();
async function hubCheck(sid: string, staffId: string): Promise<CheckReply | null> {
  const base = E('HUB_INTERNAL_URL'), keyId = E('HUB_KEY_ID'), secret = E('HUB_KEY_SECRET');
  if (!base || !keyId || !secret) return null;
  const path = '/internal/v1/sso/check', body = JSON.stringify({ sid, staff_id: staffId, biz: 'buyback' });
  try {
    const r = await fetch(base.replace(/\/$/, '') + path, { method: 'POST', body, signal: AbortSignal.timeout(3000), headers: { 'content-type': 'application/json', ...signRequest({ keyId, secret, method: 'POST', pathAndQuery: path, body }) } });
    return r.ok ? ((await r.json()) as CheckReply) : null;
  } catch { return null; }
}
async function staffCookie(req: NextRequest): Promise<string | null> {
  const secret = E('SESSION_SECRET');
  const raw = req.cookies.get(cookieName('buyback'))?.value;
  if (!secret || !raw) return null;
  const s = await open(raw, secret).catch(() => null);
  if (!s) return clearCookieHeader('buyback');
  const st = standing(s, false);
  if (st.state === 'ended') return clearCookieHeader('buyback');
  if (st.state !== 'check') return null;
  const reply = await hubCheck(s.sid, s.staff_id);
  if (!reply) return standing(s, false, undefined, false).state === 'ended' ? clearCookieHeader('buyback') : null;
  const next = applyCheck(s, reply);
  return next ? setCookieHeader('buyback', await seal(next, secret)) : clearCookieHeader('buyback');
}

export async function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const out = new Headers();
  const https = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const { nonce } = applySecurity(out, { turnstile: true, upgrade: https });
  if (dev) out.set('Content-Security-Policy', (out.get('Content-Security-Policy') ?? '').replace("script-src ", "script-src 'unsafe-eval' "));
  const plain: Record<string, string> = Object.fromEntries(out.entries());
  // the address the visitor used (Caddy and server/entry.mjs pass it on), not the inner port the app listens on
  const seen = (() => { const h = req.headers.get('x-forwarded-host') ?? req.headers.get('host'); const u = new URL(req.url); if (h && /^[a-z0-9.-]+(:\d+)?$/i.test(h)) u.host = h; return u.toString(); })();
  if (crossSiteWriteRefused(req.method, seen, req.headers.get('origin'), req.headers.get('sec-fetch-site'), ['/api/webhooks/', '/api/tick', '/internal/', '/unsubscribe/', '/price-alerts/', '/api/mcp', '/api/oauth/', '/api/inbound/'])) return crossSiteRefusal(plain);
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, plain);
  // REQ-667 (0069): a retired model's page answers 410 Gone
  if ((req.method === 'GET' || req.method === 'HEAD') && modelSlugOf(url.pathname) && await retiredModelPage(url.pathname)) return goneResponse(plain);
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('content-security-policy', out.get('Content-Security-Policy') ?? '');
  h.set('x-pathname', url.pathname);
  const portal = /^\/(staff|admin)(\/|$)/.test(url.pathname);
  const cookie = portal ? await staffCookie(req) : null;
  if (cookie?.includes('Max-Age=0')) {
    // the session ended: clear it and send the person to sign in again
    const back = NextResponse.redirect(new URL(`/sso/start?next=${encodeURIComponent(url.pathname)}`, seen));
    back.headers.append('set-cookie', cookie);
    return back;
  }
  const res = NextResponse.next({ request: { headers: h } });
  for (const [k, v] of out) res.headers.set(k, v);
  if (cookie) res.headers.append('set-cookie', cookie);
  // a public programmatic page (same for everyone): the Node entry may keep it in the page store (server/page-store.mjs)
  if (req.method === 'GET' && !url.search && PROGRAMMATIC.test(url.pathname) && !SESSION_COOKIE.test(req.headers.get('cookie') ?? '')) res.headers.set('x-page-public', '1');
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|icon|apple-icon).*)'] };
