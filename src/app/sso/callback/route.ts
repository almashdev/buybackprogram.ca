import { exchangeCode, newSession, readFlowCookie, seal, setCookieHeader, verifyAssertion } from '@almash/kit/sso';
import { env, ROLES, SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { hubKeys, hubPost } from '@/server/hub';

export const dynamic = 'force-dynamic';
const fail = (why: string) => new Response(`Sign-in did not complete (${why}). Close this tab and start again from the hub.`, { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
const jti = { remember: (id: string, expires: Date) => rpc<boolean>('sso_jti_remember', { p_jti: id, p_expires: expires.toISOString() }) };

// The hub sends the person back with a one-time code. It is traded for the signed assertion on the private network,
// checked (signature, audience, age, nonce, replay, second factor, a role this business knows), then the session starts.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cookie = (req.headers.get('cookie') ?? '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === `__Host-${SLUG}_sso`)?.[1];
  const flow = readFlowCookie(cookie, u.searchParams.get('state'));
  if (!flow) return fail('state');
  const assertion = await exchangeCode((path, body) => hubPost(path, body), u.searchParams.get('code') ?? '');
  if (!assertion) return fail('code');
  const v = await verifyAssertion(assertion, { slug: SLUG, nonce: flow.nonce, roles: ROLES, jti, keys: hubKeys(), issuer: env.hubIssuer, minSfa: flow.minSfa });
  if (!v.ok) return fail(v.reason);
  const c = v.claims;
  const session = newSession({ sid: c.sid, sub: c.sub, role: c.owner ? 'admin' : c.role, functions: c.functions, aal: c.aal, sfa: c.sfa, mv: c.mv });
  const kept = await rpc<{ refused?: boolean }>('staff_sign_in', { p: { id: c.sub, email: c.email, name: c.name, role: c.role, owner: c.owner, sid: c.sid, mv: c.mv } });
  if (kept.refused) return fail('access ended');
  const value = await seal(session, env.sessionSecret);
  const h = new Headers({ location: flow.next, 'cache-control': 'no-store' });
  h.append('set-cookie', setCookieHeader(SLUG, value));
  h.append('set-cookie', `__Host-${SLUG}_sso=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 302, headers: h });
}
