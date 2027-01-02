import { chatSend, chatView } from '@/server/chat';
import { rpc } from '@/server/db';
import { getSeller } from '@/server/seller';

export const dynamic = 'force-dynamic';
const NS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
// The public chat: POST one line (a new chat starts without a token), GET the chat by its token to see replies.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ ok: false, message: 'Type your message.' }, { status: 400, headers: NS });
  const r = await chatSend(b, await getSeller());
  return Response.json(r, { status: r.ok ? 200 : 422, headers: NS });
}
export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get('t');
  if (!t) return Response.json({ on: await rpc<boolean>('setting_bool', { p_key: 'chat_enabled', p_default: true }).catch(() => false), greeting: await rpc<string>('setting_text', { p_key: 'chat_greeting', p_default: '' }).catch(() => '') }, { headers: NS });
  const v = await chatView(t, await getSeller());
  return v ? Response.json(v, { headers: NS }) : Response.json({ status: 'closed', has_email: false, messages: [] }, { status: 404, headers: NS });
}
