import { refusalMessage } from '@almash/kit/db';
import { shotResult, type ShotItem } from '@/features/device-test/shot';
import { NotSetUp, readPhoto } from '@/integrations/media';
import { rpc } from '@/server/db';
import { saveUpload } from '@/server/files';
import { allowed, clientKey } from '@/server/forms';

export const dynamic = 'force-dynamic';
const no = (message: string, status = 422) => Response.json({ ok: false, message }, { status, headers: { 'cache-control': 'no-store' } });
// A self-test screenshot (the *#06# screen or the battery health screen): saved as the seller's file on that sale, then
// read by the vision adapter. A number that cannot be read, or the adapter not being set up, leaves it for staff.
export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 16 * 1024 * 1024) return no('The file is larger than 15 MB.', 413);
  const f = await req.formData().catch(() => null);
  const file = f?.get('file'), token = f?.get('token'), item = f?.get('item');
  if (!f || !(file instanceof File)) return no('Choose a screenshot to add.', 400);
  if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token) || (item !== 'imei_shot' && item !== 'battery_shot')) return no('That test link is not valid.', 404);
  const who = await clientKey();
  if (!(await allowed('upload', who.key, 30, '1 hour'))) return no('Too many uploads from this connection. Try again in an hour.', 429);
  const saleId = await rpc<string | null>('self_test_sale', { p_token: token });
  if (!saleId) return no('This test link is closed. Start a new test from your sale page.', 404);
  const up = await saveUpload(file, 'test_shot', saleId, {});
  if (!up.ok) return no(up.message);
  let read: Record<string, string> | null = null;
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    try { read = await readPhoto(new Uint8Array(await file.arrayBuffer()), file.type, item === 'imei_shot' ? 'imei_screen' : 'battery_screen'); }
    catch (e) { if (!(e instanceof NotSetUp)) read = null; }
  }
  const r = shotResult(item as ShotItem, read);
  try { await rpc('self_test_save', { p_token: token, p: { item, outcome: r.outcome, value: r.value, doc_ids: [up.id] } }); }
  catch (e) { return no(refusalMessage(e)); }
  return Response.json({ ok: true, outcome: r.outcome, message: r.shown }, { status: 201, headers: { 'cache-control': 'no-store' } });
}
