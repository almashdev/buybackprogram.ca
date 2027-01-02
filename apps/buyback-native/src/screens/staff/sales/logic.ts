// Pure helpers for the Sales desk screens (no React Native import, so they run under node --test).
export const STATUS: Record<string, string> = { requested: 'Draft offer', offered: 'Offer sent', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'On the bench', inspected: 'Inspected', final_offer_sent: 'Final offer sent',
  final_offer_accepted: 'Final offer accepted', paid_out: 'Paid out', closed: 'Closed', declined: 'Declined', expired: 'Expired', return_due: 'Return due', returned: 'Returned', cancelled: 'Cancelled' };
export const KIND: Record<string, string> = { sell: 'Sell request', bulk: 'Bulk enquiry', contact: 'Message', ask_us: 'Price question', call: 'Call', unfinished: 'Unfinished form',
  buy: 'Wants to buy', game: 'Prize game', chat: 'Website chat', callback: 'Call back', partner: 'From a partner' };
export const GRADE: Record<string, string> = { A: 'A, like new', B: 'B, good', C: 'C, fair', D: 'D, broken', P: 'For parts' };

/** Whole dollars as the site shows them (the site's cad helper). */
export const cad = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `$${Math.round(cents / 100).toLocaleString('en-CA')}`);
/** A tip or a payout keeps its cents, as on the site: "$20.01", and "$20" when there are none. */
export const exact = (cents: number | null | undefined): string => (cents && cents % 100 ? `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : cad(cents));
/** A state on its own, as in a badge, starts with a capital; the name iPhone or iPad stays as it is. */
export const upFirst = (t: string): string => (/^i[A-Z]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
/** An iPhone writes "Dec 7 at 2:30 PM" where the site has "Dec 7, 2:30 p.m.": one way everywhere. */
export const siteTime = (t: string): string => t.replace(' at ', ', ').replace(/\s*\b([AP])\.?M\b\.?/i, (_, x: string) => ` ${x.toLowerCase()}.m.`);
/** A short Toronto time like the site's, for example "Dec 7, 2:30 p.m.". */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  try { return siteTime(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)); } catch { return d.toISOString().slice(0, 16).replace('T', ' '); }
}
/** A date with no time, such as 2026-12-24, as "Dec 24, 2026"; a month such as 2026-12 as "Dec 2026". */
export function day(d: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d ?? ''); if (!m) return d ?? '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', year: 'numeric', ...(m[3] ? { day: 'numeric' } : {}) }).format(new Date(`${m[1]}-${m[2]}-${m[3] ?? '01'}T00:00:00Z`));
}
/** The dates inside a sentence, in words. */
export const dayWords = (t: string): string => t.replace(/\b\d{4}-\d\d-\d\d\b(?!T)/g, (d) => day(d));
export function waitWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}
export const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '');
/** The price form of one model on /staff/prices: only the sizes and conditions that have no price yet. */
export function modelPriceForm<F extends { k: string }, T extends { fields: F[] }>(a: T, m: { left: Array<{ storage: string; conditions: string[] }> }): T {
  const want = new Set(m.left.flatMap((l) => l.conditions.map((c) => `c_${l.storage.toLowerCase()}_${c.replace(/-/g, '_')}`)));
  return { ...a, fields: a.fields.filter((f) => want.has(f.k)) };
}
/** The case-insensitive match the search field uses. */
export const matches = (hay: Array<string | null | undefined>, q: string) => { const n = q.trim().toLowerCase(); return n === '' || hay.some((h) => (h ?? '').toLowerCase().includes(n)); };
export const lateLead = (l: { status?: string; first_reply_at?: string | null; first_reply_due_at?: string | null }, now = Date.now()) => l.status === 'new' && !l.first_reply_at && !!l.first_reply_due_at && Date.parse(l.first_reply_due_at) < now;
export const place = (v: { city: string | null; region: string | null; country: string | null }) => [v.city, v.region, v.country && v.country !== 'CA' ? v.country : null].filter(Boolean).join(', ') || 'Not known';
export const words = (s: string) => s.replace(/\bwont_/g, "won't ").replace(/_/g, ' ');

/** My page: the address as it is typed. Small letters, digits and single dashes, at most 30; a dash at the end stays while typing. */
export const typedHandle = (v: string) => v.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 30);
/** What stops the save of a page, or null. The database checks the same and more. */
export function pageProblem(f: { name: string; handle: string; items: string[] }, limit: number | null): string | null {
  if (!f.name.trim()) return 'Add your name.';
  if (!/^[a-z0-9](-?[a-z0-9]){2,29}$/.test(f.handle)) return 'Choose a page address of 3 to 30 letters and numbers.';
  return limit !== null && f.items.length > limit ? `Your plan shows up to ${limit}. Take off ${f.items.length - limit}.` : null;
}
