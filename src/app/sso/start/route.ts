import { beginSignIn } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';

export const dynamic = 'force-dynamic';
// Staff sign-in starts here: a state and nonce in a short cookie, then the hub's sign-in page (two-step is checked there).
export async function GET(req: Request) {
  const f = beginSignIn({ slug: SLUG, hubPublicUrl: env.hubPublicUrl, next: new URL(req.url).searchParams.get('next') });
  return new Response(null, { status: 302, headers: { location: f.url, 'set-cookie': f.cookie, 'cache-control': 'no-store' } });
}
