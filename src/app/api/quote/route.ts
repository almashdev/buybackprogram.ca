import { allowed, clientKey } from '@/server/forms';
import { rpc } from '@/server/db';

// The estimator's quote: the price-table price for the answers, frozen and held. No price in the table: ask_us.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('quote', who.key, 40, '1 hour'))) return Response.json({ error: 'Too many quotes from this connection. Try again in an hour.' }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const s = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null);
  const model = s(b?.model, /^[a-z0-9-]{2,80}$/), storage = s(b?.storage, /^[0-9]{1,4}(GB|TB)$/), condition = s(b?.condition, /^(like-new|good|fair|broken)$/);
  if (!model || !storage || !condition) return Response.json({ error: 'Choose the model, storage and condition.' }, { status: 400 });
  const q = await rpc('quote_make', { p: { model, storage, condition, carrier_locked: b?.carrier_locked === true, quantity: Number.isInteger(b?.quantity) ? b?.quantity : 1, visitor: s(b?.vid, /^[A-Za-z0-9-]{8,64}$/) } });
  return Response.json(q, { headers: { 'cache-control': 'no-store' } });
}
