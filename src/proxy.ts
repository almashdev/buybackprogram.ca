import { NextResponse, type NextRequest } from 'next/server';
import { applySecurity, createShield, crossSiteRefusal, crossSiteWriteRefused, shieldResponse } from '@almash/kit/security';

// Before every page and route: the nonce CSP and security headers, the cross-site write guard (webhooks and the
// internal API are signed and check their own signature), and the bot shield (crawlers get no portal pages).
const shield = createShield({ portalSegments: ['admin', 'staff', 'sso', 'sign-in', 'my-request', 'unsubscribe'], queryViewPattern: /^\/(sell|worth|business)\// }).shield;
const dev = process.env.NODE_ENV !== 'production';

export function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const out = new Headers();
  const https = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const { nonce } = applySecurity(out, { turnstile: true, upgrade: https });
  if (dev) out.set('Content-Security-Policy', (out.get('Content-Security-Policy') ?? '').replace("script-src ", "script-src 'unsafe-eval' "));
  const plain: Record<string, string> = Object.fromEntries(out.entries());
  if (crossSiteWriteRefused(req.method, req.url, req.headers.get('origin'), req.headers.get('sec-fetch-site'), ['/api/webhooks/', '/api/tick', '/internal/', '/unsubscribe/'])) return crossSiteRefusal(plain);
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, plain);
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('content-security-policy', out.get('Content-Security-Policy') ?? '');
  h.set('x-pathname', url.pathname);
  const res = NextResponse.next({ request: { headers: h } });
  for (const [k, v] of out) res.headers.set(k, v);
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|icon|apple-icon).*)'] };
