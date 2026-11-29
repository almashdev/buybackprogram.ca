import { refusalMessage } from '@almash/kit/db';
import { cleanValue } from '@/features/device-test/shot';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

export const dynamic = 'force-dynamic';
const no = (message: string, status = 422) => Response.json({ ok: false, message }, { status, headers: { 'cache-control': 'no-store' } });
const OUT = ['pass', 'fail', 'skipped', 'unsupported'];
// One answer of the seller's self-test, or its end. The link in the address is the only key: it opens one test of one
// phone and nothing else. The database holds every rule (the test is open, the check is part of it, a skip has a reason).
export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 8000) return no('That answer is too long.', 413);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof b?.token === 'string' && /^[0-9a-f]{32}$/.test(b.token) ? b.token : null;
  if (!b || !token) return no('That test link is not valid.', 404);
  const who = await clientKey();
  if (!(await allowed('device_test', who.key, 400, '1 hour'))) return no('Too many answers from this connection. Wait a little.', 429);
  try {
    if (b.finish === true) return Response.json(await rpc('self_test_finish', { p_token: token }), { headers: { 'cache-control': 'no-store' } });
    const item = typeof b.item === 'string' && /^[a-z][a-z0-9_]{1,49}$/.test(b.item) ? b.item : null;
    const choice = typeof b.choice === 'string' && /^[a-z0-9_]{1,30}$/.test(b.choice) ? b.choice : null;
    const outcome = typeof b.outcome === 'string' && OUT.includes(b.outcome) ? b.outcome : null;
    if (!item || (!choice && !outcome)) return no('Say how the test went.');
    const p = { item, outcome, choice, value: cleanValue(b.value), skip_reason: typeof b.skip_reason === 'string' ? b.skip_reason.slice(0, 300) : null, client: { ua: (who.ua ?? '').slice(0, 200) } };
    return Response.json(await rpc('self_test_save', { p_token: token, p }), { headers: { 'cache-control': 'no-store' } });
  } catch (e) { return no(refusalMessage(e)); }
}
