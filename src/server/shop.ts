import 'server-only';
import { checkUpload, RULES } from '@almash/kit/security';
import type { Kind } from '@almash/kit/by-category';
import { refusalMessage } from '@almash/kit/db';
import type { NewsKind } from '@/features/shop/news';
import { kindOf } from '@/features/shop/pick';
import { smallPhoto } from '@/integrations/media/edit';
import { rpc } from './db';
import { store, storeFile, type Saved } from './files';
import { ask } from './staff';
import { ownerOf } from './uploads';

// The resale shop (ported from the earlier resale branch): public reads are fresh on every view, so a sold device
// leaves the shop at once. Photos: the type is read from the bytes (JPEG or PNG), the key is built here, the database
// (door, Sales, Intake and Admin) records it, and a photo is public only while its device is listed or reserved.

export interface ShopItem {
  number: string; title: string; storage: string | null; condition: string; condition_label: string; condition_summary: string; colour: string | null;
  description: string | null; price_cents: number; status: 'listed' | 'reserved'; kind: string | null; kind_label: string | null; updated_at: string; photos: string[];
}
/** The devices for sale; shopRead throws on a failed read (the sitemap answers 503 instead of dropping them). */
export const shopRead = (): Promise<ShopItem[]> => rpc<ShopItem[]>('shop_list');
export const shopList = (): Promise<ShopItem[]> => shopRead().catch(() => []);
/** One device by its number. Addresses are lowercase (`/shop/s1001`, the kit's canonical rule); the number is S1001. */
export const shopItem = (n: string): Promise<ShopItem | null> => (/^s[0-9]{4,8}$/i.test(n) ? rpc<ShopItem | null>('shop_item', { p_number: n.toUpperCase() }) : Promise.resolve(null));
/** The kinds of device with the price each starts from; none when the read fails, and the shop shows its list as always. */
export const shopKinds = (): Promise<Kind[]> => rpc<Kind[]>('shop_kinds').catch(() => []);
/** The form for new devices by email (0174): closed while there is no mailing address in Settings, or when the read fails. */
export const shopNewsForm = (): Promise<{ open: boolean; kinds: NewsKind[] }> => rpc<{ open: boolean; kinds: NewsKind[] }>('shop_news_form').catch(() => ({ open: false, kinds: [] }));
/** The device we pick of a kind: the lowest price that works and is available, or null. */
export const shopPick = (kind: string): Promise<ShopItem | null> => (kindOf(kind) ? rpc<ShopItem | null>('shop_pick', { p_kind: kind }) : Promise.resolve(null));
export const shopPath = (number: string): string => `/shop/${number.toLowerCase()}`;

/** The staff_do call: the signed-in person on the website (default), or the phone key's person for the app. */
type StaffDo = (name: string, params: Record<string, unknown>) => Promise<unknown>;
const asSession: StaffDo = (name, params) => ask('staff_do', name, params);

export async function addShopPhoto(itemId: string, file: File, by: { staffId: string; headers?: Headers; run?: StaffDo }): Promise<Saved> {
  if (!/^[0-9a-f-]{36}$/.test(itemId)) return { ok: false, status: 422, message: 'That device was not found.' };
  if (file.size > RULES.photo.maxBytes) return { ok: false, status: 422, message: `The file is larger than ${Math.round(RULES.photo.maxBytes / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, RULES.photo);
  if (!c.ok) return { ok: false, status: 422, message: c.message };
  return storeFile({ headers: by.headers, owner: ownerOf.staff(by.staffId), place: 'shop_photo', about: itemId, prefix: 'resale', ext: c.ext, bytes, contentType: c.contentType },
    async (key) => await (by.run ?? asSession)('resale_photo_add', { item_id: itemId, key, content_type: c.contentType, bytes: bytes.length }) as { id: string });
}

export async function removeShopPhoto(photoId: string, run: StaffDo = asSession): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const r = await run('resale_photo_remove', { id: photoId }) as { key: string };
    await store().delete(r.key).catch(() => undefined);
    return { ok: true };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}

/** One photo: public while its device is in the shop (cached briefly), staff always (private). */
export async function shopPhotoResponse(id: string, staffId: string | null): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!/^[0-9a-f-]{36}$/.test(id)) return none;
  const d = await rpc<{ key: string; content_type: string; public: boolean } | null>('shop_photo', { p_id: id, p_staff: staffId }).catch(() => null);
  const file = d ? await store().get(d.key) : null;
  if (!d || !file) return none;
  return new Response(file.body as BodyInit, { headers: { 'content-type': d.content_type, 'content-length': String(file.body.length), 'content-disposition': 'inline',
    'x-content-type-options': 'nosniff', 'cache-control': d.public ? 'public, max-age=300' : 'private, no-store' } });
}

/** The small copies already made, by photo: a photo never changes, so a copy is made once a run. */
const small = new Map<string, Uint8Array>();
/** The same photo at 256 pixels and under 30 KB, for the phone widget (REQ-120): public photos only, asked of the database each time. */
export async function smallShopPhotoResponse(id: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!/^[0-9a-f-]{36}$/.test(id)) return none;
  const d = await rpc<{ key: string } | null>('shop_photo', { p_id: id, p_staff: null }).catch(() => null);
  if (!d) return none;
  let made = small.get(id);
  if (!made) {
    const file = await store().get(d.key);
    made = (file && (await smallPhoto(file.body))) ?? undefined;
    if (!made) return none;
    if (small.size >= 200) small.delete(small.keys().next().value!);
    small.set(id, made);
  }
  return new Response(made as BodyInit, { headers: { 'content-type': 'image/jpeg', 'content-length': String(made.length), 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=300' } });
}
