import { rpc } from '@/server/db';
import { store } from '@/server/files';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The result of a photo touch-up, for Intake and Admin only. The original is served by /files/<id> as before.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getStaff();
  const { id } = await params;
  if (!me || (me.role !== 'admin' && me.role !== 'intake') || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const f = await rpc<{ after: string | null; after_type: string | null } | null>('photo_edit_files', { p_id: id });
  const file = f?.after ? await store().get(f.after) : null;
  if (!f?.after || !file) return new Response('Not found', { status: 404 });
  return new Response(file.body as BodyInit, { headers: { 'content-type': f.after_type ?? 'image/jpeg', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow' } });
}
