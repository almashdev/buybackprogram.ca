import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

export const dynamic = 'force-dynamic';
// A price feed for a partner site or directory, by its own token: every model we buy with its current price range.
const cell = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32,80}$/.test(token)) return new Response('Not found', { status: 404 });
  if (!(await allowed('feed', (await clientKey()).key, 60, '1 hour'))) return new Response('Too many requests', { status: 429 });
  const f = await rpc<{ format: 'json' | 'csv'; rows: Array<Record<string, string | number>> } | null>('channel_feed', { p_token: token });
  if (!f) return new Response('Not found', { status: 404 });
  const head = { 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' };
  if (f.format === 'json') return Response.json({ source: 'https://buybackprogram.ca', currency: 'CAD', models: f.rows }, { headers: head });
  const cols = ['model', 'type', 'url', 'low_cad', 'high_cad', 'set_on'];
  return new Response([cols.join(','), ...f.rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n'), { headers: { ...head, 'content-type': 'text/csv; charset=utf-8' } });
}
