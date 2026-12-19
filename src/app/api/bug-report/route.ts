import { readBugReport, bugShotKey } from '@almash/kit/bug-report';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { door } from '@/server/db';
import { store } from '@/server/files';
import { getStaff } from '@/server/staff';

// "Report a bug": the form the kit's button sends (what happened, expected, steps, how bad, the page, the browser's last errors
// and up to six pictures). Staff only. The pictures are stored privately; the database checks the rest and makes an urgent To do
// for "blocks my work".
export const dynamic = 'force-dynamic';
const say = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
export async function POST(req: Request): Promise<Response> {
  const s = await getStaff();
  if (!s || s.suspended) return say({ ok: false, message: 'Sign in again to send a report.' }, 401);
  const form = await req.formData().catch(() => null);
  const r = await readBugReport(form, { origin: new URL(req.url).origin, portals: ['staff', 'admin'], schema: SCHEMA_MARKER, userAgent: req.headers.get('user-agent') });
  if (!r.ok) return say({ ok: false, message: r.message }, r.status);
  const screenshots: Array<{ path: string; mime: string; bytes: number; kind: string }> = [];
  try {
    for (const shot of r.shots) {
      const path = bugShotKey(r.report.id, shot.ext);
      await store().put(path, shot.bytes, shot.mime);
      screenshots.push({ path, mime: shot.mime, bytes: shot.bytes.length, kind: shot.kind });
    }
  } catch {
    await Promise.all(screenshots.map((x) => store().delete(x.path).catch(() => undefined)));
    return say({ ok: false, message: 'The pictures could not be saved just now. Send the report again in a minute.' }, 503);
  }
  try {
    await door({ id: s.id, aal: s.aal }, 'staff_do', 'bug_report', { ...r.report, portal: s.role === 'admin' ? 'admin' : 'staff', screenshots });
    return say({ ok: true });
  } catch (e) {
    // the report was refused (the daily limit, a bad field): the pictures stored for it are removed, not left behind
    await Promise.all(screenshots.map((x) => store().delete(x.path).catch(() => undefined)));
    return say({ ok: false, message: e instanceof Error ? e.message : 'The report could not be sent.' }, 422);
  }
}
