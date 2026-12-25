import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import { refusalMessage } from '@almash/kit/db';
import { checkPageDomains } from '@almash/kit/personal-page/domains';
import { HANDLE_RE, type PersonalPageData } from '@almash/kit/personal-page/model';
import { checkUpload, RULES } from '@almash/kit/security';
import { pageChoices, type MyPage } from '@/features/staff-pages/model';
import { env } from '@/lib/env';
import type { AppFunction } from '@/lib/db/types';
import { door, rpc } from './db';
import { store } from './files';
import { clientKey, human, NOT_HUMAN } from './forms';
import { catalogue } from './site';

// Staff pages (REQ-115, 0110) for the site, the staff portal and the phone app. The rules are in the database (app.page_*, app.plan_*);
// the staff id is always the signed-in person's, so no call names another person's page.
export interface Done { ok: boolean; message: string }

// ---------------------------------------------------------------- the public page
export const staffPage = (handle: string): Promise<PersonalPageData | null> => (HANDLE_RE.test(handle) ? rpc<PersonalPageData | null>('page_public', { p: { handle } }) : Promise.resolve(null));
export const photoFile = (key: string | null | undefined): string | null => key?.split('/').pop() ?? null;
export const photoPath = (p: { handle: string; photo_key: string | null }): string | null => (p.photo_key ? `/p/${p.handle}/photo/${photoFile(p.photo_key)}` : null);
export interface LivePage { handle: string; name: string; headline: string | null; updated_at: string; domain: string | null }
export const livePages = (): Promise<LivePage[]> => rpc<LivePage[]>('page_live_paths');

const none = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
async function photo(key: string | null | undefined, cache: string): Promise<Response> {
  const got = key ? await store().get(key) : null;
  return got ? new Response(got.body as BodyInit, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': cache } }) : none();
}
/** The photo of a live page, by its own name only. */
export async function publicPhoto(handle: string, file: string): Promise<Response> {
  const p = await staffPage(handle).catch(() => null);
  return photo(p && photoFile(p.photo_key) === file ? p.photo_key : null, 'public, max-age=3600');
}
/** The person's own photo, before the page is live too. */
export const myPhoto = async (staffId: string): Promise<Response> => photo((await myPage(staffId)).mine.page?.photo_key, 'private, no-store');

/** On a person's own domain this site's bot check cannot run (its key names this site only). The form carries the time it was drawn,
 *  signed: it comes back between 3 seconds and 12 hours later, on top of the hidden field and the limit per address. */
const mark = (handle: string, at: string) => createHmac('sha256', env.sessionSecret).update(`page-form|${handle}|${at}`).digest('hex').slice(0, 40);
export const formStamp = (handle: string, now = Date.now()): string => `${now}.${mark(handle, String(now))}`;
export function stampOk(handle: string, v: string, now = Date.now()): boolean {
  const [at = '', sig = ''] = v.split('.'), age = now - Number(at);
  return !!env.sessionSecret && /^\d{13}$/.test(at) && /^[0-9a-f]{40}$/.test(sig) && timingSafeEqual(Buffer.from(sig), Buffer.from(mark(handle, at))) && age >= 3000 && age <= 12 * 3600_000;
}
export interface PageMessage { handle: string; name: string; email: string; phone: string; message: string }
/** A message from a page's form: a lead of that person (app.page_lead holds the limits and the rules). */
export async function sendPageMessage(m: PageMessage, bot: { stamp: string } | { token: string }): Promise<Done> {
  const who = await clientKey();
  if (!('stamp' in bot ? stampOk(m.handle, bot.stamp) : await human(bot.token, who.ip))) return { ok: false, message: NOT_HUMAN };
  try { await rpc('page_lead', { p: { ...m, rate_key: who.key ?? 'unknown' } }); return { ok: true, message: '' }; } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}

// ---------------------------------------------------------------- the person's own page
const as = <T,>(id: string, call: 'staff_read' | 'staff_do', name: string, p: Record<string, unknown> = {}) => door<T>({ id, aal: 'aal2' }, call, name, p);
export const myPage = (staffId: string): Promise<MyPage> => as<MyPage>(staffId, 'staff_read', 'my_page');
export interface PageForm { name: string; handle: string; headline: string; bio: string; items: string[] }

/** Drawn again as a 640 px square JPEG, so nothing of the original file (its place, its time) stays in it. */
async function square(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const { default: sharp } = await import('sharp');
    return new Uint8Array(await sharp(bytes, { limitInputPixels: 50_000_000, failOn: 'error' }).timeout({ seconds: 20 }).rotate().resize(640, 640, { fit: 'cover', position: 'attention' }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer());
  } catch { return null; }
}
/** Save the page. `file`: a new photo, null takes the photo away, undefined keeps it. */
export async function savePage(staffId: string, f: PageForm, file?: File | null): Promise<Done> {
  let key: string | null = null;
  if (file) {
    if (file.size > RULES.photo.maxBytes) return { ok: false, message: `The photo is larger than ${Math.round(RULES.photo.maxBytes / 1024 / 1024)} MB. Choose a smaller one.` };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pic = checkUpload(bytes, RULES.photo).ok ? await square(bytes) : null;
    if (!pic) return { ok: false, message: 'That photo could not be read. Choose a JPG, PNG or WebP.' };
    key = `pages/${staffId}/${crypto.randomUUID()}.jpg`;
    await store().put(key, pic, 'image/jpeg');
  }
  try {
    const out = await as<MyPage>(staffId, 'staff_do', 'page_save', { ...f, ...(file !== undefined ? { photo_key: key } : {}) });
    if (out.replaced) await store().delete(out.replaced).catch(() => undefined);
    return { ok: true, message: 'Saved.' };
  } catch (e) { if (key) await store().delete(key).catch(() => undefined); return { ok: false, message: refusalMessage(e) }; }
}
/** A new photo, or null to take it off; the rest of the page stays. */
export async function setPhoto(staffId: string, file: File | null): Promise<Done> {
  try {
    const g = (await myPage(staffId)).mine.page;
    if (!g) return { ok: false, message: 'Save your page first.' };
    const now = new Set(pageChoices(await catalogue()).map((c) => c.id));
    const r = await savePage(staffId, { name: g.name, handle: g.handle, headline: g.headline ?? '', bio: g.bio ?? '', items: g.items.filter((i) => now.has(i)) }, file);
    return r.ok ? { ok: true, message: file ? 'Your photo is on the page.' : 'Photo removed.' } : r;
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
/** Publish, hide, the own domain, or the photo off. */
export async function pageAct(staffId: string, act: string, domain = ''): Promise<Done> {
  try {
    switch (act) {
      case 'publish': await as(staffId, 'staff_do', 'page_publish', { live: true }); return { ok: true, message: 'Your page is live.' };
      case 'unpublish': await as(staffId, 'staff_do', 'page_publish', { live: false }); return { ok: true, message: 'Your page is hidden.' };
      case 'domain': await as(staffId, 'staff_do', 'page_domain', { domain: domain.slice(0, 300) }); return { ok: true, message: domain.trim() ? 'Saved. Add the two records below where you bought the domain.' : 'Your own web address is off.' };
      case 'photo_off': return await setPhoto(staffId, null);
      default: return { ok: false, message: 'That action is not available.' };
    }
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
/** The tick: the DNS records of own domains (TXT _page-verify.<domain>). */
export const checkDomains = () => checkPageDomains({ rpc: (fn, args) => rpc(fn as AppFunction, args) }, resolveTxt);
