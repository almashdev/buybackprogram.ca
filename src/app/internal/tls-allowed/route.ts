import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// Caddy asks this before it gets a certificate for a name or passes a visitor on: 200 "ok" only for the proven own domain of a live
// staff page whose plan has it. When the database does not answer: 503, so Caddy asks again later and never gets a certificate on a guess.
const say = (text: string, status: number) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
export async function GET(req: Request): Promise<Response> {
  const host = (new URL(req.url).searchParams.get('domain') ?? '').trim().toLowerCase();
  if (!/^[a-z0-9.-]{4,253}$/.test(host)) return say('no', 404);
  try { return (await rpc<boolean>('page_host_allowed', { p_host: host })) === true ? say('ok', 200) : say('no', 404); } catch { return say('try again', 503); }
}
