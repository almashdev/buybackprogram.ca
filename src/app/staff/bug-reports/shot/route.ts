import { door } from '@/server/db';
import { store } from '@/server/files';
import { getStaff } from '@/server/staff';

// A bug report's picture, for its reporter and Admins only (the database decides who may open the report).
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  const s = await getStaff();
  const u = new URL(req.url), id = u.searchParams.get('id') ?? '', n = Number(u.searchParams.get('n'));
  if (!s || s.suspended || !/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(n) || n < 0) return new Response('Not found', { status: 404 });
  const b = await door<{ screenshots: Array<{ path: string }> }>({ id: s.id, aal: s.aal }, 'staff_read', 'bug_reports', { id }).catch(() => null);
  const shot = b?.screenshots[n];
  const f = shot ? await store().get(shot.path).catch(() => null) : null;
  if (!f) return new Response('Not found', { status: 404 });
  return new Response(f.body as BodyInit, { headers: { 'content-type': f.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}
