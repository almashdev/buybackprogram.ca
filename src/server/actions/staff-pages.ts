'use server';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { HANDLE_RE } from '@almash/kit/personal-page/model';
import { foreignHost } from '@/features/staff-pages/model';
import { ORIGIN } from '@/lib/site-seo';
import { pageRoute } from '../page-host';
import { getStaff } from '../staff';
import { pageAct, savePage, sendPageMessage, type Done } from '../staff-pages';

// The forms of staff pages (0110): a visitor's message, and the person's own page. Rules: src/server/staff-pages.ts.
export interface WriteState { sent: boolean; error: string | null; at: number; values: { name?: string; email?: string; phone?: string; message?: string } }
const text = (f: FormData, k: string, max: number) => { const v = f.get(k); return typeof v === 'string' ? v.slice(0, max) : ''; };

export async function writeToPage(_p: WriteState, f: FormData): Promise<WriteState> {
  const values = { name: text(f, 'name', 120), email: text(f, 'email', 254), phone: text(f, 'phone', 32), message: text(f, 'message', 2000) }, handle = text(f, 'handle', 40), at = Date.now();
  if (text(f, 'website', 200)) return { sent: true, error: null, values: {}, at }; // the hidden field: a bot hears "sent" and nothing is kept
  if (!HANDLE_RE.test(handle)) return { sent: false, error: 'This page is not taking messages right now.', values, at };
  const h = await headers(), other = foreignHost(h.get('x-forwarded-host') ?? h.get('host'), [new URL(ORIGIN).hostname]);
  const own = other ? (await pageRoute(other).catch(() => null))?.handle === handle : false;
  const r = await sendPageMessage({ handle, ...values }, own ? { stamp: text(f, 'stamp', 80) } : { token: text(f, 'cf-turnstile-response', 2048) });
  return r.ok ? { sent: true, error: null, values: {}, at } : { sent: false, error: r.message, values, at };
}

/** `at` marks a change that was kept, so the form is drawn again from what was saved. */
export interface PageState extends Done { at?: number }
/** Everything a person does with their own page. The session says whose page it is; the form cannot. */
export async function myPageAction(_p: PageState, f: FormData): Promise<PageState> {
  const staff = await getStaff();
  if (!staff || staff.suspended) return { ok: false, message: 'Your session ended. Sign in again.' };
  const act = text(f, 'do', 20), file = f.get('photo');
  const r = act === 'save'
    ? await savePage(staff.id, { name: text(f, 'name', 200), handle: text(f, 'handle', 60), headline: text(f, 'headline', 400), bio: text(f, 'bio', 4000), items: f.getAll('items').filter((x): x is string => typeof x === 'string').slice(0, 300) }, file instanceof File && file.size ? file : undefined)
    : await pageAct(staff.id, act, text(f, 'domain', 300));
  if (!r.ok) return r;
  revalidatePath('/staff/my-page');
  return { ...r, at: Date.now() };
}
