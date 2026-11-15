import { metaSignatureOk, parseMeta, verifyTokenOk } from '@/integrations/meta';
import { rpc } from '@/server/db';
import { runMeta } from '@/server/meta';

// Meta's webhook for Messenger, Instagram and WhatsApp. GET is the one-time subscription check; POST carries messages,
// signed with the app secret over the raw body (refused without it).
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get('hub.mode') === 'subscribe' && verifyTokenOk(q.get('hub.verify_token'))) return new Response(q.get('hub.challenge') ?? '', { status: 200 });
  return new Response('refused', { status: 403 });
}
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 500_000 || !metaSignatureOk(raw, req.headers.get('x-hub-signature-256'))) return new Response('refused', { status: 403 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response('bad body', { status: 400 }); }
  for (const m of parseMeta(body).slice(0, 50)) await rpc('meta_inbound', { p: m }).catch(() => undefined);
  await runMeta().catch(() => undefined);
  return new Response('ok');
}
