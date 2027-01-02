import { crossSite } from '@/server/cross-site';
import { door } from '@/server/db';
import { staffInbox } from '@/server/inbox';
import { getStaff } from '@/server/staff';

// The inbox of the staff portal (0173; kit inbox): the signed-in person only; the database decides what they see and may do.
export const dynamic = 'force-dynamic';
const say = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'cache-control': 'private, no-store' } });
export async function POST(req: Request) {
  const s = await getStaff();
  if (!s || s.suspended) return say({ ok: false, error: 'Sign in again.' }, 401);
  if (crossSite(req)) return say({ ok: false, error: 'origin' }, 403);
  const raw = await req.text().catch(() => '');
  let b: unknown = null;
  try { b = raw.length <= 90_000 ? JSON.parse(raw) : null; } catch { /* no JSON: refused below */ }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return say({ ok: false, error: 'body' }, 400);
  const me = { id: s.id, aal: s.aal };
  return say(await staffInbox(s.id, (call, name, p) => door(me, call, name, p), b as Record<string, unknown>));
}
