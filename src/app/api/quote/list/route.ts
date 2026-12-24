import { refusalMessage } from '@almash/kit/db';
import { cleanItems } from '@/lib/quote-list';
import { allowed, clientKey } from '@/server/forms';
import { rpc } from '@/server/db';

// The estimator's list: prices every device from the price table and holds the prices. A price past its last day comes
// back as today's price (repriced); a device with no price comes back as "ask us" and is never in the total.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('quote_list', who.key, 120, '1 hour'))) return Response.json({ error: 'Too many quotes from this connection. Try again in an hour.' }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const items = cleanItems(b?.items);
  if (!items) return Response.json({ error: 'Choose the model, storage and condition of each device.' }, { status: 400 });
  try {
    return Response.json(await rpc('quote_list', { p: { items, visitor: typeof b?.vid === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(b.vid) ? b.vid : null } }), { headers: { 'cache-control': 'no-store' } });
  } catch (e) { return Response.json({ error: refusalMessage(e) }, { status: 400 }); }
}
