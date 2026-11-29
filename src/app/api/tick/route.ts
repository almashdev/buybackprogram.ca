import { constantTimeEqual } from '@almash/kit/sso';
import { env } from '@/lib/env';
import { runTick } from '@/server/tick';

export const dynamic = 'force-dynamic';
// The minute tick. The server's scheduler calls it with the shared secret; without the secret set it answers 503.
export async function POST(req: Request) {
  if (!env.tickSecret) return new Response('not configured', { status: 503 });
  if (!constantTimeEqual(req.headers.get('authorization') ?? '', `Bearer ${env.tickSecret}`)) return new Response('unauthorized', { status: 401 });
  const results = await runTick();
  return Response.json({ ok: results.every((r) => r.ok), jobs: results }, { headers: { 'cache-control': 'no-store' } });
}
