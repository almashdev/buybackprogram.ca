import { rpc } from '@/server/db';
import { saveReceipt, saveUpload, type UploadKind } from '@/server/files';
import { allowed, clientKey } from '@/server/forms';
import { getSeller } from '@/server/seller';
import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
const SELLER_KINDS = ['id_front', 'id_back', 'device_photo'], STAFF_KINDS = ['intake_photo', 'label', 'return_label', 'other', 'device_photo'];
const no = (message: string, status = 422) => Response.json({ ok: false, message }, { status, headers: { 'cache-control': 'no-store' } });
// One upload door for sellers (private link or account: ID and device photos) and for staff (inspection photos, labels).
// Many photos go out behind the person: one sent twice with the same key is stored once (server/uploads.ts).
// The file type is read from its bytes, the key is built by the server, and the database decides whether it is allowed.
export async function POST(req: Request) {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 16 * 1024 * 1024) return no('The file is larger than 15 MB.', 413);
  const f = await req.formData().catch(() => null);
  const file = f?.get('file');
  if (!f || !(file instanceof File)) return no('Choose a file to upload.', 400);
  const kind = String(f.get('kind'));
  const s = (k: string) => { const v = f.get(k); return typeof v === 'string' && v ? v : null; };
  if (kind === 'receipt') {
    const staff = await getStaff();
    if (!staff) return no('Your session ended. Sign in again, then press Retry.', 401);
    if (staff.suspended || (staff.role !== 'admin' && staff.role !== 'finance')) return no('Receipts are added by Finance.', 403);
    if (!/^[0-9a-f-]{36}$/.test(s('expense_id') ?? '')) return no('That expense was not found.', 404);
    const r = await saveReceipt(file, s('expense_id')!, { staffId: staff.id, headers: req.headers, run: (name, p) => ask('staff_do', name, p) });
    return Response.json(r, { status: r.ok ? 201 : r.status, headers: { 'cache-control': 'no-store' } });
  }
  if (s('sale_id')) {
    const staff = await getStaff();
    if (!staff) return no('Your session ended. Sign in again, then press Retry.', 401);
    if (staff.suspended) return no('You do not have access.', 403);
    if (!STAFF_KINDS.includes(kind) || !/^[0-9a-f-]{36}$/.test(s('sale_id')!)) return no('That file type is not accepted here.');
    if (kind === 'intake_photo' && staff.role !== 'admin' && staff.role !== 'intake') return no('Inspection photos are added by Intake.', 403);
    const r = await saveUpload(file, kind as UploadKind, s('sale_id')!, { staffId: staff.id, deviceId: s('device_id'), item: s('item'), headers: req.headers });
    return Response.json(r, { status: r.ok ? 201 : r.status, headers: { 'cache-control': 'no-store' } });
  }
  if (!SELLER_KINDS.includes(kind)) return no('That file type is not accepted here.');
  const who = await clientKey();
  if (!(await allowed('upload', who.key, 90, '1 hour'))) return no('Too many uploads from this connection. The rest follows by itself.', 429);
  const token = s('token'), seller = token ? null : await getSeller();
  if (!token && !seller) return no('Sign in again, then press Retry.', 401);
  const saleId = await rpc<string | null>('sale_id_for', { p_token: token && /^[0-9a-f]{32,80}$/.test(token) ? token : null, p_seller: seller?.id ?? null, p_id: !token && /^[0-9a-f-]{36}$/.test(s('id') ?? '') ? s('id') : null });
  if (!saleId) return no('That sale was not found.', 404);
  const r = await saveUpload(file, kind as UploadKind, saleId, { headers: req.headers });
  return Response.json(r, { status: r.ok ? 201 : r.status, headers: { 'cache-control': 'no-store' } });
}
