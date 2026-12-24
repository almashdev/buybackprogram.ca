import { addPriceWatch } from '@/server/forms';

// "Tell me when this price goes up": one email address, one device. The words agreed to are kept with it.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, { status: 400 });
  const r = await addPriceWatch(b);
  return Response.json(r, { status: r.ok ? 201 : 422, headers: { 'cache-control': 'no-store' } });
}
