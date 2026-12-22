import { handleVoiceUpload, VOICE_DAILY_CAP } from '@almash/kit/dictation';
import { rpc } from '@/server/db';
import { getStaff } from '@/server/staff';

// Speak instead of typing (REQ-112, reference platform REQ-1190, kit dictation): a staff member's recording becomes text and is
// thrown away. 60 clips a person a day. Cross-site writes are refused by the proxy. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request) {
  const st = await getStaff();
  if (!st || st.suspended) return Response.json({ ok: false, message: 'Sign in first.' }, { status: 401, headers: H });
  const ok = await rpc<boolean>('rate_check', { p_key: `voice:${st.id}`, p_max: VOICE_DAILY_CAP, p_window: '1 day' }).catch(() => false);
  if (!ok) return Response.json({ ok: false, message: "You have used today's voice limit. Type it, or try again tomorrow." }, { status: 429, headers: H });
  const r = await handleVoiceUpload(await req.formData().catch(() => null), process.env);
  return Response.json(r.body, { status: r.status, headers: H });
}
