import { NextResponse, type NextRequest } from 'next/server';
import { safeNext } from '@almash/kit/security';
import { googleReady, googleStart } from '@/integrations/google/oauth';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Start sign-in with Google: the state, the PKCE verifier and where to go after are kept in a short cookie.
export async function GET(req: NextRequest) {
  const m = await rpc<{ google: boolean }>('signin_methods').catch(() => ({ google: false }));
  if (!googleReady() || !m.google) return NextResponse.redirect(new URL('/account/sign-in', env.appUrl));
  const g = googleStart(`${env.appUrl}/account/sign-in/google/callback`);
  const res = NextResponse.redirect(g.url);
  res.cookies.set('bb_google', JSON.stringify({ s: g.state, v: g.verifier, n: safeNext(req.nextUrl.searchParams.get('next'), '/account') }), { httpOnly: true, secure: env.appUrl.startsWith('https'), sameSite: 'lax', path: '/account/sign-in/google', maxAge: 600 });
  return res;
}
