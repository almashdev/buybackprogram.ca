import { addShopPhoto, removeShopPhoto } from '@/server/shop';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
// Staff add or remove a shop photo. The door decides who may (Sales, Intake, Admin); the type is read from the bytes.
export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return reply({ ok: false, message: 'Your session ended. Sign in again, then press Retry.' }, 401);
  if (staff.suspended) return reply({ ok: false, message: 'You do not have access.' }, 403);
  if (Number(req.headers.get('content-length') ?? 0) > 13 * 1024 * 1024) return reply({ ok: false, message: 'The file is larger than 12 MB.' }, 413);
  const f = await req.formData().catch(() => null);
  if (!f) return reply({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  const remove = f.get('remove');
  if (typeof remove === 'string' && remove) { const r = await removeShopPhoto(remove); return reply(r, r.ok ? 200 : 422); }
  const file = f.get('file');
  if (!(file instanceof File)) return reply({ ok: false, message: 'Choose a photo to upload.' }, 400);
  const r = await addShopPhoto(String(f.get('item_id') ?? ''), file, { staffId: staff.id, headers: req.headers });
  return reply(r, r.ok ? 201 : r.status);
}
