import { NextResponse, type NextRequest } from 'next/server';
import { refusalMessage } from '@almash/kit/db';
import { safeNext } from '@almash/kit/security';
import { googleFinish, googleReady } from '@/integrations/google/oauth';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';
import { openSellerSession } from '@/server/seller';

// Back from Google: the state must match the cookie; the database finds, links or makes the account.
const back = (why: string) => NextResponse.redirect(new URL(`/account/sign-in?google=${encodeURIComponent(why)}`, env.appUrl));
export async function GET(req: NextRequest) {
  const raw = req.cookies.get('bb_google')?.value;
  let c: { s?: string; v?: string; n?: string } = {};
  try { c = raw ? JSON.parse(raw) : {}; } catch { c = {}; }
  const code = req.nextUrl.searchParams.get('code'), state = req.nextUrl.searchParams.get('state');
  if (!googleReady() || !code || !state || !c.s || state !== c.s || !c.v) return back('Sign-in with Google did not finish. Try again.');
  const who = await clientKey();
  if (!(await allowed('seller_google', who.key, 20, '1 hour'))) return back('Too many tries. Wait a little.');
  let id: string;
  try {
    const g = await googleFinish(code, c.v, `${env.appUrl}/account/sign-in/google/callback`);
    id = await rpc<string>('seller_oauth', { p: { provider: 'google', sub: g.sub, email: g.email, email_verified: String(g.email_verified), name: g.name } });
  } catch (e) { return back(e instanceof Error && /google/.test(e.message) ? 'Google did not confirm who you are. Try again.' : refusalMessage(e)); }
  await openSellerSession(id, who.ua);
  const res = NextResponse.redirect(new URL(safeNext(c.n ?? null, '/account'), env.appUrl));
  res.cookies.set('bb_google', '', { path: '/account/sign-in/google', maxAge: 0 });
  return res;
}
