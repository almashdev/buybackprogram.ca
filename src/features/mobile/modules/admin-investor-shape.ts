// REQ-094, Admin slice: the investor portal pages for the app (same words as @almash/kit/investor/ui, same data as the
// site's portal). Pure code, unit tested. The investor session token is "bbi_" and the 43 characters the site keeps in its cookie.
import { longDay, versionLine } from './admin-pages.ts';
import type { AdminPage, Block, Row } from './admin-shape.ts';

export const BBI = /^bbi_[A-Za-z0-9_-]{43}$/;
/** The session token inside a "bbi_" bearer, or null. */
export const sessionOf = (t: unknown): string | null => (typeof t === 'string' && BBI.test(t) ? t.slice(4) : null);
/** The 43-character link token from a pasted sign-in link ("https://.../investor/in/<token>") or the token alone, else null. */
export function linkToken(s: unknown): string | null {
  const m = typeof s === 'string' ? /([A-Za-z0-9_-]{43})(?:[/?#\s]|$)/.exec(s.trim().slice(-300)) : null;
  return m ? m[1]! : null;
}
export interface InvLib { kinds: Array<{ key: string; label: string; items: Array<{ id: string; title: string; version: number; file_kind: 'pdf' | 'link'; updated_on: string; size_bytes?: number | null; archived?: boolean }> }> }
export interface InvMe { id: string; name: string; email: string; unread: number; notices: Array<{ item: string; version: number; title: string; at: string; read: boolean }> }
export interface Feed { id: string; title: string; date: string | null; points: string[] }
const size = (n: number | null | undefined) => (!n ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const docBlocks = (lib: InvLib, limit?: number): Block[] => {
  const kinds = lib.kinds.map((k) => ({ ...k, items: k.items.filter((i) => !i.archived) })).filter((k) => k.items.length > 0);
  if (!kinds.length) return [{ t: 'p', text: 'The documents are being prepared. Each one is emailed to you as it is added.' }];
  let left = limit ?? Infinity; const out: Block[] = [];
  for (const k of kinds) { if (left <= 0) break; const items = k.items.slice(0, left); left -= items.length;
    out.push({ t: 'card', title: k.label, blocks: [{ t: 'rows', empty: '', rows: items.map((i): Row => ({ title: i.title, doc: { item: i.id, kind: i.file_kind }, lines: [`${versionLine(i)}${i.size_bytes ? `, ${size(i.size_bytes)}` : ''}`] })) }] }); }
  return out;
};
const feedBlock = (business: string, feed: Feed[], compact: boolean): Block => feed.length === 0
  ? { t: 'card', title: `What's new at ${business}`, blocks: [{ t: 'p', text: 'The first release notes appear here as they are written.' }] }
  : { t: 'card', title: `What's new at ${business}`, blocks: [...(compact ? [] : [{ t: 'p' as const, text: `What each release of the ${business} platform added, in plain words, newest first.` }]),
    { t: 'rows', empty: '', rows: feed.map((f) => ({ title: f.title, lines: [f.date ? longDay(f.date) : 'built, going live soon', ...f.points.slice(0, compact ? 3 : undefined)] })) }] };

export function investorHomePage(business: string, me: InvMe, lib: InvLib, feed: Feed[]): AdminPage {
  return { title: `Hello ${me.name.split(/\s+/)[0]}`, purpose: `Your ${business} documents and what each release added.`, blocks: [{ t: 'card', title: 'Latest documents', blocks: docBlocks(lib, 4) }, feedBlock(business, feed.slice(0, 3), true)] };
}
export function investorDocumentsPage(lib: InvLib): AdminPage {
  return { title: 'Documents', purpose: 'The business plan, the financial forecast, the pitch deck and the feature decks, at their latest version. A PDF opens through a private link that works for 5 minutes.', blocks: docBlocks(lib) };
}
export function investorUpdatesPage(business: string, me: InvMe, feed: Feed[]): AdminPage {
  return { title: 'Updates', blocks: [...(me.notices.length ? [{ t: 'card' as const, title: 'Document notices', blocks: [{ t: 'rows' as const, empty: '', rows: me.notices.map((n): Row => ({ title: `${n.read ? '' : 'New: '}${n.title}, version ${n.version}`, lines: [longDay(n.at)], doc: { item: n.item, kind: 'pdf' } })) }] }] : []), feedBlock(business, feed, false)] };
}
