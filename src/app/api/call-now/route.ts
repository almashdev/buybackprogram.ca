import { pageField } from '@almash/kit/track';
import { refusalMessage } from '@almash/kit/db';
import { e164 } from '@almash/kit/comms';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// "Call me now" under a quote: Sales are rung in the portal at once; the database keeps the daily limit per connection.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('call_now', who.key, 5, '1 hour'))) return Response.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const phone = typeof b?.phone === 'string' ? e164(b.phone) : null;
  if (!phone) return Response.json({ error: 'Enter a mobile number with the area code.' }, { status: 400 });
  try {
    const r = await rpc<{ ok: boolean; ring_seconds: number }>('site_call_start', { p: { phone, ip_key: who.key, quote_id: typeof b?.quote_id === 'string' && /^[0-9a-f-]{36}$/.test(b.quote_id) ? b.quote_id : null,
      path: pageField(b?.path) ?? null, visitor: typeof b?.vid === 'string' ? b.vid.slice(0, 64) : null } });
    return Response.json(r, { status: 201 });
  } catch (e) { return Response.json({ error: refusalMessage(e) }, { status: 400 }); }
}
