import { after } from 'next/server';
import { submitCall } from '@/server/calls';
import { runMail } from '@/server/mail';

// Book a call with Sales, and move or cancel it by the private link of the lead.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') return Response.json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, { status: 400 });
  const r = await submitCall(b);
  if (r.ok) after(() => runMail().catch(() => undefined)); // the invite now, not on the next tick
  return Response.json(r, { status: r.ok ? 200 : 422, headers: { 'cache-control': 'no-store' } });
}
