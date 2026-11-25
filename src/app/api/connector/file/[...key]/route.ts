import { rpc } from '@/server/db';
import { store } from '@/server/files';
import { readConnectorFileLink } from '@/server/connector-files';

// A file a connector read gave (0066): the signed link names the document and the person; the database decides again
// whether that person may open it (and logs an ID image opening). Never cached, never indexed.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff' };
export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const l = await readConnectorFileLink(key, new URL(req.url).searchParams);
  if (!l) return new Response('This link is not valid or has expired: ask the connector again.', { status: 403, headers: H });
  const d = await rpc<{ key: string; content_type: string } | null>('document_open', { p_id: l.docId, p_staff: l.staffId, p_seller: null, p_sale_token: null });
  const file = d ? await store().get(d.key) : null;
  if (!d || !file) return new Response('Not found', { status: 404, headers: H });
  return new Response(file.body as BodyInit, { headers: { ...H, 'content-type': d.content_type, 'content-disposition': 'inline' } });
}
