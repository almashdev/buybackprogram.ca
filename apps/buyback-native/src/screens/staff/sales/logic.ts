// Pure helpers for the Sales desk screens (no React Native import, so they run under node --test).
export const STATUS: Record<string, string> = { requested: 'Draft offer', offered: 'Offer sent', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'On the bench', inspected: 'Inspected', final_offer_sent: 'Final offer sent',
  final_offer_accepted: 'Final offer accepted', paid_out: 'Paid out', closed: 'Closed', declined: 'Declined', expired: 'Expired', return_due: 'Return due', returned: 'Returned', cancelled: 'Cancelled' };
export const KIND: Record<string, string> = { sell: 'Sell request', bulk: 'Bulk enquiry', contact: 'Message', ask_us: 'Price question', call: 'Call' };
export const GRADE: Record<string, string> = { A: 'A, like new', B: 'B, good', C: 'C, fair', D: 'D, broken', P: 'For parts' };

/** Whole dollars as the site shows them (the site's cad helper). */
export const cad = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `$${Math.round(cents / 100).toLocaleString('en-CA')}`);
/** A short Toronto time like the site's, for example "Dec 7, 2:30 p.m.". */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d); } catch { return d.toISOString().slice(0, 16).replace('T', ' '); }
}
export function waitWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}
export function sortUnanswered<T extends { kind: string; waiting_since: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (Number(a.kind !== 'chat') - Number(b.kind !== 'chat')) || Date.parse(a.waiting_since) - Date.parse(b.waiting_since));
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
export const words = (s: string) => s.replace(/_/g, ' ');
/** The menu of the More tab: each page and the roles that open it, as on the website's menu. */
export const MENU: Array<{ to: string; label: string; roles: string[] }> = [
  { to: '/staff/leads', label: 'Leads', roles: ['sales'] }, { to: '/staff/business', label: 'Business', roles: ['sales'] }, { to: '/staff/chats', label: 'Chats', roles: ['sales'] }, { to: '/staff/unanswered', label: 'Unanswered', roles: ['sales'] },
  { to: '/staff/sales', label: 'Sales', roles: ['sales', 'intake', 'finance'] }, { to: '/staff/quotes', label: 'Quotes', roles: ['sales'] }, { to: '/staff/prices', label: 'Price table', roles: ['sales'] }, { to: '/staff/market-prices', label: 'Market prices', roles: ['sales'] }, { to: '/staff/visitors', label: 'Live visitors', roles: ['sales'] },
  { to: '/staff/live-map', label: 'Live map', roles: ['sales'] }, { to: '/staff/dashboard', label: 'Dashboard', roles: ['sales'] }, { to: '/staff/model', label: 'Finance model', roles: ['finance'] },
  { to: '/staff/todos', label: 'To do', roles: [] }, { to: '/staff/activity', label: 'Activity', roles: [] }, { to: '/staff/bug-reports', label: 'Bug reports', roles: [] }, { to: '/staff/guide', label: 'Guide', roles: [] }, { to: '/staff/academy', label: 'Academy', roles: [] }, { to: '/staff/scorecard', label: 'Scorecard', roles: [] }
];
export const menuFor = (roles: string[]) => MENU.filter((m) => m.roles.length === 0 || roles.includes('admin') || m.roles.some((r) => roles.includes(r)));
