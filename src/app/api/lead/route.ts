import { after } from 'next/server';
import { submitLead } from '@/server/forms';
import { runMail } from '@/server/mail';

// Lead capture for every public form (sell request, bulk enquiry, contact, "ask us").
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, { status: 400 });
  const r = await submitLead(b);
  if (r.ok) after(() => runMail().catch(() => undefined)); // send the confirmation now instead of on the next tick
  return Response.json(r, { status: r.ok ? 201 : 422, headers: { 'cache-control': 'no-store' } });
}
