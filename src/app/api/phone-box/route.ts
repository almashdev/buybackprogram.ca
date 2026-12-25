import { pageField } from '@almash/kit/track';
import { refusalMessage } from '@almash/kit/db';
import { e164 } from '@almash/kit/comms';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// "Prefer a call?" under a quote: the database keeps the daily limit per connection and makes the call-back lead.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('phone_box', who.key, 10, '1 hour'))) return Response.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const phone = typeof b?.phone === 'string' ? e164(b.phone) : null;
  if (!phone) return Response.json({ error: 'Enter a mobile number with the area code.' }, { status: 400 });
  try {
    const r = await rpc<{ ok: boolean; reply_time: string }>('phone_box', { p: { phone, page: who.page, ip_key: who.key, quote_id: typeof b?.quote_id === 'string' && /^[0-9a-f-]{36}$/.test(b.quote_id) ? b.quote_id : null,
      path: pageField(b?.path) ?? null, visitor: typeof b?.vid === 'string' ? b.vid.slice(0, 64) : null } });
    return Response.json(r, { status: 201 });
  } catch (e) { return Response.json({ error: refusalMessage(e) }, { status: 400 }); }
}
