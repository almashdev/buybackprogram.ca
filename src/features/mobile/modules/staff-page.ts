import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { suggestHandle } from '@almash/kit/personal-page/model';
import { ITEMS_TITLE, cnameTarget, pageChoices } from '@/features/staff-pages/model';
import { ORIGIN } from '@/lib/site-seo';
import { catalogue } from '@/server/site';
import { myPage, myPhoto, pageAct, photoFile, savePage, setPhoto } from '@/server/staff-pages';
import { MobileError, type Ctx, type Handler } from '../registry';
import { bad, ok, photoOf } from './files-upload';
import { once, ownerOf } from '@/server/uploads';
import { pageDraft, planCards } from './staff-page-shape';

// A person's own public page in the app (REQ-115, 0110): the same reads and the same writes as /staff/my-page on the site.
const read = async (staffId: string) => {
  const [me, cat] = await Promise.all([myPage(staffId), catalogue()]), key = me.mine.page?.photo_key;
  return { name: me.name, handle: suggestHandle(me.name), origin: ORIGIN, cname: cnameTarget(ORIGIN), items_title: ITEMS_TITLE, choices: pageChoices(cat).map(({ id, title, note }) => ({ id, title, note })), mine: me.mine, photo: photoFile(key), plan: planCards(me.plan) };
};
const id = (c: Ctx) => c.staff!.staff_id;
// Sales and Admin only: the database says so in its own words
const mine = async (c: Ctx) => { try { return await read(id(c)); } catch (e) { throw new MobileError(refusalMessage(e), 'refused', 403); } };
export const staffPageHandlers: Handler[] = [
  { method: 'GET', pattern: '/staff/my-page', auth: 'staff', perMinute: 60, run: mine },
  { method: 'GET', pattern: '/staff/my-page-photo', auth: 'staff', perMinute: 60, run: async (c) => {
    const r = await myPhoto(id(c));
    if (r.status !== 200) throw new MobileError('There is no photo yet.', 'not_found', 404);
    return { uri: `data:image/jpeg;base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}` };
  } },
  { method: 'POST', pattern: '/staff/my-page', auth: 'staff', perMinute: 20, write: true, run: async (c) => {
    const b = (c.body && typeof c.body === 'object' ? c.body : {}) as Record<string, unknown>, act = String(b.do ?? '');
    const r = act === 'save' ? await savePage(id(c), pageDraft(b)) : await pageAct(id(c), act, typeof b.domain === 'string' ? b.domain : '');
    if (!r.ok) throw new MobileError(r.message, 'refused', 422);
    return { message: r.message, page: await read(id(c)) };
  } }
];
/** A new photo from the phone (its own route: a photo is larger than the module route's limit). The app's upload queue sends a
 *  form with a key, and the same photo sent twice is stored once. */
export async function pagePhoto(staffId: string, b: Record<string, unknown>, headers: Headers): Promise<Response> {
  const file = photoOf(b, 'Choose a photo.');
  if (file instanceof Response) return file;
  const r = await once(headers.get('idempotency-key'), ownerOf.staff(staffId), 'page-photo', () => setPhoto(staffId, file));
  return r.ok ? ok({ message: r.message }) : bad(r.message, 'refused', 422);
}
