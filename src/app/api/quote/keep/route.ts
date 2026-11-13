import { normaliseEmail } from '@almash/kit/track';
import { allowed, clientKey } from '@/server/forms';
import { rpc } from '@/server/db';

// "Email me this quote": keeps the address with the quote so one reminder can go if the request is not finished.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('quote_keep', who.key))) return Response.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normaliseEmail(b?.email);
  if (!email || typeof b?.quote_id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.quote_id)) return Response.json({ error: 'That email address does not look right.' }, { status: 400 });
  await rpc('quote_keep', { p: { quote_id: b.quote_id, email } });
  return Response.json({ ok: true });
}
