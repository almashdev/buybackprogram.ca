import { beginSignIn } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';

export const dynamic = 'force-dynamic';
// Staff sign-in starts here: a state and nonce in a short cookie, then the hub's sign-in page (two-step is checked there).
// With fresh=1 (a money step) the hub asks for the second step again, and the callback refuses one from before this moment.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const f = beginSignIn({ slug: SLUG, hubPublicUrl: env.hubPublicUrl, next: q.get('next'), fresh: q.get('fresh') === '1' });
  return new Response(null, { status: 302, headers: { location: f.url, 'set-cookie': f.cookie, 'cache-control': 'no-store' } });
}
