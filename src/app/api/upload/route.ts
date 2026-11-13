import { rpc } from '@/server/db';
import { saveUpload, type UploadKind } from '@/server/files';
import { allowed, clientKey } from '@/server/forms';
import { getSeller } from '@/server/seller';
import { getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
const SELLER_KINDS = ['id_front', 'id_back', 'device_photo'], STAFF_KINDS = ['intake_photo', 'label', 'return_label', 'other', 'device_photo'];
const no = (message: string, status = 422) => Response.json({ ok: false, message }, { status, headers: { 'cache-control': 'no-store' } });
// One upload door for sellers (private link or account: ID and device photos) and for staff (inspection photos, labels).
// The file type is read from its bytes, the key is built by the server, and the database decides whether it is allowed.
export async function POST(req: Request) {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 16 * 1024 * 1024) return no('The file is larger than 15 MB.', 413);
  const f = await req.formData().catch(() => null);
  const file = f?.get('file');
  if (!f || !(file instanceof File)) return no('Choose a file to upload.', 400);
  const kind = String(f.get('kind'));
  const s = (k: string) => { const v = f.get(k); return typeof v === 'string' && v ? v : null; };
  const staff = s('sale_id') ? await getStaff() : null;
  if (staff) {
    if (!STAFF_KINDS.includes(kind) || !/^[0-9a-f-]{36}$/.test(s('sale_id')!)) return no('That file type is not accepted here.');
    if (kind === 'intake_photo' && staff.role !== 'admin' && staff.role !== 'intake') return no('Inspection photos are added by Intake.', 403);
    return Response.json(await saveUpload(file, kind as UploadKind, s('sale_id')!, { staffId: staff.id, deviceId: s('device_id') }));
  }
  if (!SELLER_KINDS.includes(kind)) return no('That file type is not accepted here.');
  const who = await clientKey();
  if (!(await allowed('upload', who.key, 30, '1 hour'))) return no('Too many uploads from this connection. Try again in an hour.', 429);
  const token = s('token'), seller = token ? null : await getSeller();
  const saleId = await rpc<string | null>('sale_id_for', { p_token: token && /^[0-9a-f]{32,80}$/.test(token) ? token : null, p_seller: seller?.id ?? null, p_id: !token && /^[0-9a-f-]{36}$/.test(s('id') ?? '') ? s('id') : null });
  if (!saleId) return no('That sale was not found.', 404);
  const r = await saveUpload(file, kind as UploadKind, saleId, {});
  return Response.json(r, { status: r.ok ? 201 : 422, headers: { 'cache-control': 'no-store' } });
}
