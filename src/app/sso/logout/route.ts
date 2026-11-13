import { clearCookieHeader, cookieName, open } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// Sign out: the session is revoked here (so a copied cookie is dead) and the cookie is cleared.
export async function POST(req: Request) {
  const raw = (req.headers.get('cookie') ?? '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === cookieName(SLUG))?.slice(1).join('=');
  const s = env.sessionSecret ? await open(raw, env.sessionSecret).catch(() => null) : null;
  if (s) await rpc('session_revoke', { p_sid: s.sid, p_reason: 'signed out' });
  return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': clearCookieHeader(SLUG), 'cache-control': 'no-store' } });
}
