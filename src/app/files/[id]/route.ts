import { rpc } from '@/server/db';
import { store } from '@/server/files';
import { getSeller } from '@/server/seller';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A stored file, served only after the database says this person may open it: staff by role (ID images are Finance and
// Admin only, and each opening is in the audit log), a seller only for their own sale, by account or by private link.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const t = new URL(req.url).searchParams.get('t');
  const staff = await getStaff();
  const byLink = !staff && !!t && /^[0-9a-f]{32,80}$/.test(t);
  const seller = staff || byLink ? null : await getSeller();
  const d = await rpc<{ key: string; content_type: string } | null>('document_open', { p_id: id, p_staff: staff?.id ?? null, p_seller: seller?.id ?? null, p_sale_token: byLink ? t : null });
  const file = d ? await store().get(d.key) : null;
  if (!d || !file) return new Response('Not found', { status: 404 });
  return new Response(file.body as BodyInit, { headers: { 'content-type': d.content_type, 'content-disposition': 'inline', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
