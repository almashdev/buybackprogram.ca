// REQ-094: pure helpers of the public screens (no React Native import, so they run under node --test).
// The block types mirror src/features/mobile/doc.ts on the server; the doc is the contract.
export type Cta = { label: string; to: string };
export type FormField = { name: string; label: string; kind?: 'text' | 'email' | 'phone' | 'number' | 'long' | 'pick'; required?: boolean; options?: Array<{ value: string; label: string }>; hint?: string };
export type Block =
  | { t: 'hero'; title: string; lead?: string; image?: string; alt?: string; cta?: Cta; cta2?: Cta }
  | { t: 'h2'; text: string; id?: string } | { t: 'p'; text: string } | { t: 'list'; items: string[] }
  | { t: 'steps'; word?: string; items: Array<{ title: string; text: string }> }
  | { t: 'cards'; items: Array<{ title: string; text?: string; to?: string; image?: string; alt?: string; badge?: string }> }
  | { t: 'faq'; items: Array<{ q: string; a: string }> } | { t: 'image'; url: string; alt: string; face?: true } | { t: 'links'; items: Cta[] }
  | { t: 'table'; head: string[]; rows: string[][] } | { t: 'stat'; items: Array<{ label: string; value: string }> }
  | { t: 'cta'; label: string; to: string; text?: string } | { t: 'estimator' }
  | { t: 'price_watch'; title: string; text: string; model: string; name: string; storages: string[]; devices?: Array<{ model: string; name: string; storages: string[] }>; conditions: Array<{ id: string; label: string }>; agree: string }
  | { t: 'shop_news'; title: string; text: string; kinds: Array<{ code: string; label: string }>; start: string | null; agree: string }
  | { t: 'form'; id: string; title?: string; fields: FormField[]; submit: string; done: string }
  | { t: 'note'; kind: 'ok' | 'warn' | 'bad'; text: string };
export type PageDoc = { path: string; title: string; description?: string; trail?: Cta[]; blocks: Block[]; /** a Sales person's page: a form sent within these days is theirs */ ref?: { handle: string; days: number } };
export type PageAnswer = PageDoc | { redirect: string };
export const isRedirect = (a: PageAnswer): a is { redirect: string } => 'redirect' in a;

/** "Eyebrow\nHeading" as its two parts. */
export function splitEyebrow(text: string): { eyebrow: string | null; heading: string } {
  const i = text.indexOf('\n');
  return i < 0 ? { eyebrow: null, heading: text } : { eyebrow: text.slice(0, i), heading: text.slice(i + 1) };
}
/** A link of a search page ("What is my iPhone 13 worth?") as a row of a list: the device only. */
export const shortLink = (label: string) => /^What is my (.+) worth\?$/.exec(label)?.[1] ?? (/^[a-z][A-Z]|^\S+@/.test(label) ? label : label.charAt(0).toUpperCase() + label.slice(1));
/** An in-page link ("#estimator", "#form-bulk") as its anchor, else null. */
export const anchorOf = (to: string): string | null => (to.startsWith('#') ? to.slice(1) : null);
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\+/g, ' plus ').replace(/["”]/g, ' inch ').replace(/[^a-z0-9.]+/g, ' ').trim();
/** The model lists of a page (a heading and the links under it) cut down to what was typed; the rest of the page steps aside while a person types. Same match as the site's box (src/features/models/groups.ts). */
export function findModels(blocks: Block[], typed: string): Block[] {
  const words = plain(typed).split(' ').filter(Boolean); if (!words.length) return blocks;
  const nameOf = (label: string) => label.split(':')[0]!;
  const hit = (label: string) => { const n = plain(nameOf(label)); return words.every((w) => ` ${n}`.includes(` ${w}`) || n.replace(/ /g, '').includes(w)); };
  return blocks.flatMap((b, i): Block[] => { const next = blocks[i + 1]; if (b.t !== 'h2' || next?.t !== 'links') return []; const items = next.items.filter((x) => hit(x.label)).sort((a, b) => nameOf(a.label).length - nameOf(b.label).length); return items.length ? [b, { t: 'links', items }] : []; });
}
/** The kinds asked for in the shop: every kind, or a list. A tick of one takes the other's place (the site's src/features/shop/news.ts). */
export type Kinds = 'all' | string[];
export const tickKind = (now: Kinds, code: string): Kinds => code === 'all' ? (now === 'all' ? [] : 'all') : now === 'all' ? [code] : now.includes(code) ? now.filter((x) => x !== code) : [...now, code];
/** The anchor name of a block, for in-page links. */
export function blockAnchor(b: Block): string | null {
  if (b.t === 'estimator') return 'estimator';
  if (b.t === 'price_watch') return 'price-alert';
  if (b.t === 'shop_news') return 'shop-news';
  if (b.t === 'h2') return b.id ?? null;
  if (b.t === 'form') return `form-${b.id.split(':')[0]}`;
  return null;
}
/** A link the phone handles itself (call, mail, WhatsApp chat, the careers application) instead of a native screen. */
export const isPhoneLink = (to: string) => /^(tel:|mailto:|sms:)/i.test(to) || to.startsWith('https://wa.me/') || /^https:\/\/([a-z0-9-]+\.)?almash\.ca(\/|$)/i.test(to);
/** The model a page is about, so the estimator opens on it: /worth/<model>, /sell/<model>/<place>, /offer|trade-in|cash-for/<model>. */
export function presetModel(path: string): string | null {
  const s = path.split('?')[0]!.split('/').filter(Boolean);
  if (s.length >= 2 && ['worth', 'sell', 'offer', 'trade-in', 'cash-for'].includes(s[0]!)) return s[1]!;
  return null;
}
/** The storage and condition of a price page (/worth/<model>/<storage>/<condition>, the link of a price alert), so the estimator opens with them chosen. */
export function presetSpec(path: string): { storage: string; condition: string } | null {
  const m = /^\/(?:worth|offer|trade-in|cash-for)\/[a-z0-9-]+\/([0-9]{1,4}(?:gb|tb))\/(like-new|good|fair|broken)(?:[/?#]|$)/.exec(path);
  return m ? { storage: m[1]!.toUpperCase(), condition: m[2]! } : null;
}
/** The page for a broken or cracked device opens the estimator with that condition chosen, as the site does. */
export const presetCondition = (path: string) => (/^\/sell-broken(?:[/?#]|$)/.test(path) ? 'broken' : '');
/** What is missing from a form, in the site's words ("Your name is missing."). Needs a way to reach the person too. */
export function formProblems(fields: FormField[], v: Record<string, string>): string[] {
  const out: string[] = [];
  const has = (k: string) => (v[k] ?? '').trim().length > 0;
  for (const f of fields) if (f.required && !has(f.name)) out.push(`${f.label} is missing.`);
  if (fields.some((f) => f.name === 'email') && fields.some((f) => f.name === 'phone') && !has('email') && !has('phone')) out.splice(Math.min(1, out.length), 0, 'An email address or a phone number is missing.');
  return out;
}
/** The models that match what was typed in the picker, the shortest name first: "iphone 13" offers the iPhone 13 before its Pro and Max. Nothing typed: the list as it came. */
export function pickModels<T extends { name: string }>(models: T[], typed: string): T[] {
  const t = typed.trim().toLowerCase(); if (!t) return models;
  return models.filter((m) => m.name.toLowerCase().includes(t)).sort((a, b) => a.name.length - b.name.length);
}
/** The lines after a form is sent. A confirmation by email is named only when an email address was given. */
export const doneLines = (done: string, mailed: boolean): string[] => (mailed ? done : done.replace(/A confirmation is on its way to your email\. ?/, '')).split('\n').filter(Boolean);
/** "Jan 5" style day and month for a quote's end date. */
export const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' });

/** The staff page this phone came through, for as many days as the site keeps its cookie. */
export const keepRef = (handle: string, days: number, now = Date.now()) => JSON.stringify({ handle, until: now + Math.max(1, days) * 86_400_000 });
export function readRef(v: string | null, now = Date.now()): string | undefined {
  try { const o = JSON.parse(v ?? '') as { handle?: unknown; until?: unknown }; return typeof o.handle === 'string' && typeof o.until === 'number' && o.until > now ? o.handle : undefined; } catch { return undefined; }
}
