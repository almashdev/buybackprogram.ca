import { after } from 'next/server';
import { gameCall, gameCfg } from '@/server/game';
import { runMail } from '@/server/mail';

export const dynamic = 'force-dynamic';
const NS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
export async function GET() { return Response.json(await gameCfg(), { headers: NS }); }
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ ok: false, message: 'Reload the page and try again.' }, { status: 400, headers: NS });
  const r = await gameCall(b);
  if (r.ok && b.action === 'claim') after(() => runMail().catch(() => undefined));
  return Response.json(r, { status: r.ok === false && r.message ? 422 : 200, headers: NS });
}
