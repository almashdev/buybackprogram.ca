import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { adminSaveDocument } from '@almash/kit/investor';
import { apiWho } from '@/server/api-access';
import { door } from '@/server/db';
import { saveReceipt, saveUpload, type Saved } from '@/server/files';
import { allowed } from '@/server/forms';
import { investorDeps } from '@/server/investor';
import { isRefusal } from '@/server/uploads';
import { addShopPhoto, removeShopPhoto } from '@/server/shop';
import { MOBILE_MIN_BUILD, READ_ONLY_KEY, UUID, bearerKey, keyRefusal } from '../contract';
import { decodeBase64, safeName } from './files-shape';

// REQ-094: file uploads from the app. The module route (api/m/v1/[...path]) refuses a JSON body over 20 KB, so a photo or a
// PDF comes through its own route file (api/m/v1/staff/ops/shop-photo, api/m/v1/admin/investor/upload), which uses this file.
// Same phone key, same write check and same rate limit as the module route; the bytes go to the same functions the website's
// upload routes call (addShopPhoto, adminSaveDocument), which read the type from the bytes and build the storage key.
const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
export const ok = (data: unknown = {}) => Response.json({ ok: true, data }, { headers: H });
export const bad = (error: string, code: 'auth' | 'refused' | 'bad_request' | 'rate' | 'update_app' | 'not_found', status: number) => Response.json({ ok: false, error, code }, { status, headers: H });

/** Who is calling: a current app with a phone key that may write. A Response is the answer to send when it is not. */
export async function callerOf(req: Request): Promise<{ staff_id: string; key_id: string } | Response> {
  const build = Number(req.headers.get('x-buyback-build') ?? '0');
  if (Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return bad('Update BuyBack to keep going.', 'update_app', 426);
  const k = bearerKey(req.headers.get('authorization'));
  const a = k ? await apiWho(`Bearer ${k}`, true) : null;
  if (!a || !a.ok) return bad(...keyRefusal(a));
  return a.who.scope === 'write' ? { staff_id: a.who.staff_id, key_id: a.who.key_id } : bad(READ_ONLY_KEY, 'refused', 403);
}
/** The body, read with a running cap: a chunked body with no length header is never buffered past the limit. Null: it is larger. */
export async function capped(req: Request, limit: number): Promise<Buffer | null> {
  if (Number(req.headers.get('content-length') ?? 0) > limit) return null;
  const parts: Uint8Array[] = [];
  if (req.body) {
    const rd = req.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read().catch(() => ({ done: true, value: undefined })); if (done) break; n += value!.length; if (n > limit) { await rd.cancel().catch(() => {}); return null; } parts.push(value!); }
  }
  return Buffer.concat(parts);
}
/** Who is calling (a write key), then the body under `limit` bytes: JSON, or a form with a `file` as the app's upload queue sends it
 *  (JSON with base64 stays for installed older versions). A Response is the answer to send when it fails. */
export async function readCall(req: Request, limit: number, bucket: string): Promise<{ staffId: string; body: Record<string, unknown>; headers: Headers } | Response> {
  const a = await callerOf(req);
  if (a instanceof Response) return a;
  // many photos picked at once arrive close together, each once; a refusal here is tried again by the phone
  const type = req.headers.get('content-type') ?? '', form = type.startsWith('multipart/form-data');
  if (!(await allowed(`m:POST${bucket}:${form ? 'form:' : ''}${a.key_id}`, null, form ? 120 : 20, '1 minute'))) return bad('Too many tries. Wait a minute and try again.', 'rate', 429);
  const sent = await capped(req, limit);
  if (!sent) return bad('That file is too large.', 'bad_request', 413);
  let body: unknown = null;
  try { body = form ? Object.fromEntries(await new Response(new Uint8Array(sent), { headers: { 'content-type': type } }).formData()) : JSON.parse(sent.toString('utf8')); } catch { /* answered below */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('The file could not be read. Try again.', 'bad_request', 400);
  return { staffId: a.staff_id, body: body as Record<string, unknown>, headers: req.headers };
}
/** The photo of a call: the file of a form, or the older base64 JSON. A Response when there is none or it is too large. */
export function photoOf(b: Record<string, unknown>, none: string): File | Response {
  if (b.file instanceof File) return b.file.size ? b.file : bad(none, 'bad_request', 400);
  const bytes = decodeBase64(b.data, MAX_PHOTO);
  return bytes ? new File([bytes as BlobPart], safeName(b.name, 'photo.jpg')) : bad(typeof b.data === 'string' && b.data ? 'The file is larger than 12 MB.' : none, 'bad_request', 400);
}
const saved = (r: Saved) => (r.ok ? ok({ id: r.id }) : bad(r.message, 'refused', r.status));

const MAX_PHOTO = 12 * 1024 * 1024, MAX_PDF = 20 * 1024 * 1024;
/** Add or remove a Shop photo as this staff member: the website's addShopPhoto and removeShopPhoto, with this person's database door. */
export async function shopPhoto(staffId: string, b: Record<string, unknown>, headers: Headers): Promise<Response> {
  const run = (name: string, p: Record<string, unknown>) => door({ id: staffId, aal: 'aal2' }, 'staff_do', name, p);
  try {
    if (typeof b.remove === 'string' && b.remove) {
      if (!UUID.test(b.remove)) return bad('That photo was not found.', 'bad_request', 404);
      const r = await removeShopPhoto(b.remove, run);
      return r.ok ? ok() : bad(r.message, 'refused', 422);
    }
    const file = photoOf(b, 'Choose a photo to upload.');
    return file instanceof Response ? file : saved(await addShopPhoto(String(b.item_id ?? ''), file, { staffId, headers, run }));
  } catch (e) { return bad(refusalMessage(e), 'refused', isRefusal(e) ? 422 : 503); }
}

const SALE_KINDS = ['intake_photo', 'label', 'return_label', 'other', 'device_photo'] as const;
/** Add an inspection photo, a label or another file to a sale, as the website's upload door does for staff (same kinds, same Intake rule, saveUpload). */
export async function saleFile(staffId: string, b: Record<string, unknown>, headers: Headers): Promise<Response> {
  const kind = SALE_KINDS.find((k) => k === b.kind), sale = String(b.sale_id ?? ''), device = typeof b.device_id === 'string' && b.device_id ? b.device_id : null;
  if (!kind || !UUID.test(sale) || (device && !UUID.test(device))) return bad('That file type is not accepted here.', 'bad_request', 400);
  try {
    const as = <T,>(name: string, p: Record<string, unknown> = {}) => door<T>({ id: staffId, aal: 'aal2' }, 'staff_read', name, p);
    const who = await as<{ role: string }>('whoami');
    if (kind === 'intake_photo' && who.role !== 'admin' && who.role !== 'intake') return bad('Inspection photos are added by Intake.', 'refused', 403);
    if (!(await as('sale_get', { id: sale }))) return bad('That sale was not found.', 'not_found', 404);
    const file = photoOf(b, 'Choose a file to upload.');
    return file instanceof Response ? file : saved(await saveUpload(file, kind, sale, { staffId, deviceId: device, item: typeof b.item === 'string' && b.item ? b.item : null, headers }));
  } catch (e) { return bad(refusalMessage(e), 'refused', isRefusal(e) ? 422 : 503); }
}

/** The receipt of an expense, a photo or a PDF: the website's rules (saveReceipt), with this person's database door. */
export async function receiptFile(staffId: string, b: Record<string, unknown>, headers: Headers): Promise<Response> {
  const expense = String(b.expense_id ?? '');
  if (!UUID.test(expense)) return bad('That expense was not found.', 'not_found', 404);
  try {
    const file = photoOf(b, 'Choose a file to upload.');
    return file instanceof Response ? file : saved(await saveReceipt(file, expense, { staffId, headers, run: (name, p) => door({ id: staffId, aal: 'aal2' }, 'staff_do', name, p) }));
  } catch (e) { return bad(refusalMessage(e), 'refused', isRefusal(e) ? 422 : 503); }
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
