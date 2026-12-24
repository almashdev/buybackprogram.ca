import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { adminSaveDocument } from '@almash/kit/investor';
import { apiWho } from '@/server/api-access';
import { door } from '@/server/db';
import { saveUpload } from '@/server/files';
import { allowed, clientKey } from '@/server/forms';
import { investorDeps } from '@/server/investor';
import { addShopPhoto, removeShopPhoto } from '@/server/shop';
import { MOBILE_MIN_BUILD, UUID, bearerKey } from '../contract';
import { decodeBase64, safeName } from './files-shape';

// REQ-094: file uploads from the app. The module route (api/m/v1/[...path]) refuses a JSON body over 20 KB, so a photo or a
// PDF comes through its own route file (api/m/v1/staff/ops/shop-photo, api/m/v1/admin/investor/upload), which uses this file.
// Same phone key, same write check and same rate limit as the module route; the bytes go to the same functions the website's
// upload routes call (addShopPhoto, adminSaveDocument), which read the type from the bytes and build the storage key.
const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
export const ok = (data: unknown = {}) => Response.json({ ok: true, data }, { headers: H });
export const bad = (error: string, code: 'auth' | 'refused' | 'bad_request' | 'rate' | 'update_app' | 'not_found', status: number) => Response.json({ ok: false, error, code }, { status, headers: H });

/** Who is calling (a write key), then the JSON body under `limit` bytes. A Response is the answer to send when it fails. */
export async function readCall(req: Request, limit: number, bucket: string): Promise<{ staffId: string; body: Record<string, unknown> } | Response> {
  const build = Number(req.headers.get('x-buyback-build') ?? '0');
  if (Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return bad('Update BuyBack to keep going.', 'update_app', 426);
  const k = bearerKey(req.headers.get('authorization'));
  const a = k ? await apiWho(`Bearer ${k}`) : null;
  if (!a || !a.ok) return bad('Sign in again with your phone key.', 'auth', 401);
  if (a.who.scope !== 'write') return bad('This phone key is read only. Ask an Admin for a key that may change things.', 'refused', 403);
  const who = await clientKey();
  if (!(await allowed(`m:POST${bucket}:${a.who.key_id}`, null, 20, '1 minute'))) return bad('Too many tries. Wait a minute and try again.', 'rate', 429);
  if (Number(req.headers.get('content-length') ?? 0) > limit) return bad('That file is too large.', 'bad_request', 413);
  void who;
  // read with a running cap: a chunked body with no length header is never buffered past the limit
  let text = '';
  if (req.body) {
    const rd = req.body.getReader(), dec = new TextDecoder(); let n = 0;
    for (;;) { const { done, value } = await rd.read().catch(() => ({ done: true, value: undefined })); if (done) break; n += value!.length; if (n > limit) { await rd.cancel().catch(() => {}); return bad('That file is too large.', 'bad_request', 413); } text += dec.decode(value, { stream: true }); }
  }
  if (text.length > limit) return bad('That file is too large.', 'bad_request', 413);
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* answered below */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('The file could not be read. Try again.', 'bad_request', 400);
  return { staffId: a.who.staff_id, body: body as Record<string, unknown> };
}

const MAX_PHOTO = 12 * 1024 * 1024, MAX_PDF = 20 * 1024 * 1024;
/** Add or remove a Shop photo as this staff member: the website's addShopPhoto and removeShopPhoto, with this person's database door. */
export async function shopPhoto(staffId: string, b: Record<string, unknown>): Promise<Response> {
  const run = (name: string, p: Record<string, unknown>) => door({ id: staffId, aal: 'aal2' }, 'staff_do', name, p);
  try {
    if (typeof b.remove === 'string' && b.remove) {
      if (!UUID.test(b.remove)) return bad('That photo was not found.', 'bad_request', 404);
      const r = await removeShopPhoto(b.remove, run);
      return r.ok ? ok() : bad(r.message, 'refused', 422);
    }
    const bytes = decodeBase64(b.data, MAX_PHOTO);
    if (!bytes) return bad(typeof b.data === 'string' && b.data ? 'The file is larger than 12 MB.' : 'Choose a photo to upload.', 'bad_request', 400);
    const r = await addShopPhoto(String(b.item_id ?? ''), new File([bytes as BlobPart], safeName(b.name, 'photo.jpg')), run);
    return r.ok ? ok() : bad(r.message, 'refused', 422);
  } catch (e) { return bad(refusalMessage(e), 'refused', 422); }
}

const SALE_KINDS = ['intake_photo', 'label', 'return_label', 'other', 'device_photo'] as const;
/** Add an inspection photo, a label or another file to a sale, as the website's upload door does for staff (same kinds, same Intake rule, saveUpload). */
export async function saleFile(staffId: string, b: Record<string, unknown>): Promise<Response> {
  const kind = SALE_KINDS.find((k) => k === b.kind), sale = String(b.sale_id ?? ''), device = typeof b.device_id === 'string' && b.device_id ? b.device_id : null;
  if (!kind || !UUID.test(sale) || (device && !UUID.test(device))) return bad('That file type is not accepted here.', 'bad_request', 400);
  try {
    const as = <T,>(name: string, p: Record<string, unknown> = {}) => door<T>({ id: staffId, aal: 'aal2' }, 'staff_read', name, p);
    const who = await as<{ role: string }>('whoami');
    if (kind === 'intake_photo' && who.role !== 'admin' && who.role !== 'intake') return bad('Inspection photos are added by Intake.', 'refused', 403);
    if (!(await as('sale_get', { id: sale }))) return bad('That sale was not found.', 'not_found', 404);
    const bytes = decodeBase64(b.data, MAX_PHOTO);
    if (!bytes) return bad(typeof b.data === 'string' && b.data ? 'The file is larger than 12 MB.' : 'Choose a file to upload.', 'bad_request', 400);
    const r = await saveUpload(new File([bytes as BlobPart], safeName(b.name, 'photo.jpg')), kind, sale, { staffId, deviceId: device });
    return r.ok ? ok({ id: r.id }) : bad(r.message, 'refused', 422);
  } catch (e) { return bad(refusalMessage(e), 'refused', 422); }
}

/** Add an investor document (a PDF) or a new version of one, as this Admin: the website's adminSaveDocument. */
export async function investorPdf(staffId: string, b: Record<string, unknown>): Promise<Response> {
  const bytes = decodeBase64(b.data, MAX_PDF);
  if (!bytes) return bad('The PDF must be under 20 MB.', 'bad_request', 400);
  const f = new FormData();
  for (const k of ['item', 'title', 'kind', 'kind_label', 'note']) if (typeof b[k] === 'string' && b[k]) f.set(k, b[k] as string);
  f.set('file', new File([bytes as BlobPart], safeName(b.name, 'document.pdf'), { type: 'application/pdf' }));
  const r = await adminSaveDocument(investorDeps(), staffId, f);
  return r.ok ? ok({ message: r.message }) : bad(r.message, 'refused', 422);
}
export const BODY_LIMITS = { photo: Math.ceil(MAX_PHOTO / 3) * 4 + 4096, pdf: Math.ceil(MAX_PDF / 3) * 4 + 4096 };
