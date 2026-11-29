import { getStaff } from '@/server/staff';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// Topic versions for the live lists of the portal (staff only).
export async function GET(req: Request) {
  if (!(await getStaff())) return new Response('unauthorized', { status: 401 });
  const topics = (new URL(req.url).searchParams.get('t') ?? '').split(',').filter((t) => /^[a-z_]{2,20}$/.test(t)).slice(0, 16);
  return Response.json(await rpc('live_versions', { p_topics: topics }), { headers: { 'cache-control': 'no-store' } });
}
