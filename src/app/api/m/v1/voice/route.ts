import { MAX_VOICE_BYTES, VOICE_DAILY_CAP, appVoice } from '@almash/kit/dictation';
import { apiWho } from '@/server/api-access';
import { allowed } from '@/server/forms';
import { bearerKey } from '@/features/mobile/contract';
import { bad, capped } from '@/features/mobile/modules/files-upload';
import { sellerFromRequest } from '@/features/mobile/modules/seller-auth';

// Speak instead of typing in the app (REQ-112): a clip becomes words and is thrown away. For a seller and for staff, each by the
// app's own sign-in. Its own route file because a clip is larger than the module route's body limit.
export const dynamic = 'force-dynamic';
const SELLER_CLIPS = 20;

async function handle(req: Request): Promise<Response> {
  const key = bearerKey(req.headers.get('authorization'));
  const a = key ? await apiWho(`Bearer ${key}`, true) : null;
  const staff = a?.ok && a.who.scope === 'write' ? a.who.staff_id : null;
  const id = staff ?? (key ? null : (await sellerFromRequest(req))?.id ?? null);
  let clip = req;
  if (req.method === 'POST' && id) {
    if (!(await allowed(`m:voice:${id}`, null, 10, '1 minute'))) return bad('Too many tries. Wait a minute and try again.', 'rate', 429);
    const body = await capped(req, MAX_VOICE_BYTES + 64 * 1024);
    if (!body) return bad('That recording is too long.', 'bad_request', 413);
    clip = new Request(req.url, { method: 'POST', headers: { 'content-type': req.headers.get('content-type') ?? '' }, body: new Uint8Array(body) });
  }
  const r = await appVoice(clip, { who: id, env: process.env, within: (who) => allowed('voice', who, staff ? VOICE_DAILY_CAP : SELLER_CLIPS, '1 day') });
  return Response.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
export const GET = handle;
export const POST = handle;
