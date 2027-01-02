import 'server-only';
import { investorEmail, investorLibrary, investorMe, investorNoticesRead, newToken, sha256Hex, downloadName, validLink } from '@almash/kit/investor';
import { signFileUrl } from '@almash/kit/storage';
import { appChoices } from '@/features/email-choices/model';
import { readChoices, saveFromApp } from '@/server/email-choices';
import { env } from '@/lib/env';
import { BUSINESS, investorDeps, investorFeedItems } from '@/server/investor';
import { allowed, clientKey } from '@/server/forms';
import { MobileError, type Handler } from '../registry';
import { investorDocumentsPage, investorHomePage, investorUpdatesPage, linkToken, sessionOf, type InvLib, type InvMe } from './admin-investor-shape';

// REQ-094, Admin slice: the investor portal for the app. An investor has no phone key and no cookie: they ask for the
// same one-time email link as on the site, paste it (or open it) in the app, and get a "bbi_" token that stands for the
// site's 14-day session. The token travels in the POST body (the route file gives handlers no headers). The database
// decides everything through app.investor, as on the site.
const fail = (m: string, code: 'auth' | 'bad_request' | 'not_found' | 'refused' | 'rate' = 'auth', status = 401): never => { throw new MobileError(m, code, status); };
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const session = async (b: unknown): Promise<{ cookie: string; me: InvMe }> => {
  const cookie = sessionOf(obj(b).token); if (!cookie) return fail('Sign in to see this.');
  const me = await investorMe(investorDeps(), cookie) as InvMe | null; if (!me) return fail('Sign in again. Your session ended.');
  return { cookie, me };
};

export const investorHandlers: Handler[] = [
  { method: 'POST', pattern: '/investor/sign-in', auth: 'public', perMinute: 5, run: async (c) => {
    const email = String(obj(c.body).email ?? '').trim().slice(0, 254);
    if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email)) return fail('Enter the email address your invitation went to.', 'bad_request', 400);
    const who = await clientKey();
    if (!(await allowed('investor_link', who.key, 10, '1 hour')) || !(await allowed('investor_link_to', email, 3, '1 hour'))) return fail('A link was sent a moment ago. Check your inbox, or try again in an hour.', 'rate', 429);
    const d = investorDeps(), t = await newToken();
    const m = investorEmail(d.brand, { kind: 'sign_in', link: new URL(`/investor/in/${t.token}`, d.brand.origin).toString() });
    await d.call('sign_in_request', { email, link_sha256: t.sha256, subject: m.subject, html: m.html, text: m.text }).catch(() => undefined);
    return { sent: true, message: 'If that address belongs to an investor, a sign-in link is on its way. It works once, for 30 minutes.' };
  } },
  { method: 'POST', pattern: '/investor/session', auth: 'public', perMinute: 10, run: async (c) => {
    if (!(await allowed('investor_link_use', (await clientKey()).key, 30, '1 hour'))) return fail('Too many tries. Wait a little.', 'rate', 429);
    const link = linkToken(obj(c.body).link); if (!link) return fail('That sign-in link was used or has expired. Ask for a new one below.', 'bad_request', 400);
    const s = await newToken();
    const r = await investorDeps().call<{ ok: boolean }>('sign_in_use', { link_sha256: await sha256Hex(link), session_sha256: s.sha256 }).catch(() => ({ ok: false }));
    if (!r.ok) return fail('That sign-in link was used or has expired. Ask for a new one below.', 'refused', 422);
    return { token: `bbi_${s.token}` };
  } },
  { method: 'POST', pattern: '/investor/page/:key', auth: 'public', perMinute: 60, run: async (c) => {
    const { cookie, me } = await session(c.body), d = investorDeps();
    switch (c.params.key) {
      case 'home': return { name: me.name, unread: me.unread, page: investorHomePage(BUSINESS, me, await investorLibrary(d, cookie) as InvLib, investorFeedItems()) };
      case 'documents': return { name: me.name, unread: me.unread, page: investorDocumentsPage(await investorLibrary(d, cookie) as InvLib) };
      case 'updates': { await investorNoticesRead(d, cookie); return { name: me.name, unread: 0, page: investorUpdatesPage(BUSINESS, me, investorFeedItems()) }; }
      default: return fail('Not found.', 'not_found', 404);
    }
  } },
  { method: 'POST', pattern: '/investor/emails', auth: 'public', perMinute: 60, run: async (c) => appChoices(await readChoices((await session(c.body)).me.email, ['investor'])) },
  { method: 'POST', pattern: '/investor/emails/save', auth: 'public', perMinute: 60, run: async (c) => saveFromApp((await session(c.body)).me.email, 'investor', c.body) },
  // one document: a deck link, or a PDF through the site's 5-minute signed link (the file itself, never a page)
  { method: 'POST', pattern: '/investor/document', auth: 'public', perMinute: 30, run: async (c) => {
    const { cookie } = await session(c.body), item = String(obj(c.body).item ?? '');
    if (!/^[0-9a-f-]{36}$/.test(item)) return fail('Not found.', 'not_found', 404);
    const d = investorDeps();
    const f = await d.call<{ version_id: string; version: number; file_kind: string; link_url: string | null; title: string }>('library_file', { session: await sha256Hex(cookie), item }).catch(() => null);
    if (!f) return fail('Not found.', 'not_found', 404);
    if (f.file_kind === 'link') return f.link_url && validLink(f.link_url) ? { url: f.link_url } : fail('Not found.', 'not_found', 404);
    return { url: new URL(await signFileUrl(d.fileSecret, 'GET', f.version_id, { ttlSeconds: 300, filename: downloadName(f.title, f.version), base: '/investor/file' }), env.appUrl).toString() };
  } },
  { method: 'POST', pattern: '/investor/sign-out', auth: 'public', perMinute: 20, run: async (c) => {
    const cookie = sessionOf(obj(c.body).token);
    if (cookie) await investorDeps().call('sign_out', { session: await sha256Hex(cookie) }).catch(() => undefined);
    return { out: true };
  } }
];
