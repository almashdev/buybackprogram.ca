import { rpc } from '@/server/db';
import { store } from '@/server/files';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A marketing photo: public once approved (for posts and pages); a finished one waiting for approval only to Admin
// (?check=1). Anything else is a 404.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const check = new URL(req.url).searchParams.get('check') === '1';
  const me = check ? await getStaff() : null;
  const f = check && me?.role === 'admin'
    ? await rpc<{ key: string; content_type: string } | null>('marketing_photo_check', { p_id: id })
    : await rpc<{ key: string; content_type: string } | null>('marketing_photo_public', { p_id: id });
  const file = f ? await store().get(f.key) : null;
  if (!f || !file) return new Response('Not found', { status: 404 });
  return new Response(file.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': check ? 'private, no-store' : 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
}
