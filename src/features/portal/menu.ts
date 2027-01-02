// The portal menu, one list for the menu, the desk search and its tests. Every role sees the pages its role may use, in
// a few folded groups (REQ-1187: a short menu); Admin sees everything.
export type Role = 'admin' | 'sales' | 'intake' | 'finance';
/** `n`: which count of app.today() stands beside it. */
export interface Item { href: string; label: string; roles?: Role[]; n?: 'pool' | 'bench' | 'due' | 'ids' | 'alerts' | 'todos' | 'inbox' }
export interface Group { title: string; items: Item[] }
const S: Role[] = ['sales'], I: Role[] = ['intake'], F: Role[] = ['finance'], A: Role[] = [];
export const TOP: Item[] = [{ href: '/staff', label: 'Today' }, { href: '/staff/todos', label: 'To do', n: 'todos' }];
export const GROUPS: Group[] = [
  { title: 'Customers', items: [{ href: '/staff/inbox', label: 'Inbox', roles: S, n: 'inbox' }, { href: '/staff/leads', label: 'Leads', roles: S, n: 'pool' }, { href: '/staff/calls', label: 'Calls', roles: S }, { href: '/staff/business', label: 'Business', roles: S }, { href: '/staff/outreach', label: 'Outreach', roles: S },
    { href: '/staff/quotes', label: 'Quotes', roles: S }, { href: '/staff/reviews', label: 'Reviews', roles: S }, { href: '/staff/visitors', label: 'Live visitors', roles: S }, { href: '/staff/live-map', label: 'Live map', roles: S }, { href: '/staff/my-page', label: 'My page', roles: S }] },
  { title: 'Devices', items: [{ href: '/staff/sales', label: 'Sales' }, { href: '/staff/documents', label: 'Documents to sign' }, { href: '/staff/intake', label: 'Intake', roles: I, n: 'bench' }, { href: '/staff/shop', label: 'Shop', roles: ['sales', 'intake'] },
    { href: '/staff/prices', label: 'Price table', roles: S }, { href: '/staff/market-prices', label: 'Market prices', roles: S }, { href: '/admin/market-prices', label: 'Market price rules', roles: A }] },
  { title: 'Money', items: [{ href: '/staff/payouts', label: 'Payouts', roles: F, n: 'due' }, { href: '/staff/payout-run', label: 'Payout run', roles: F }, { href: '/staff/partner-statements', label: 'Partner statements', roles: F }, { href: '/staff/identity', label: 'ID checks', roles: F, n: 'ids' }, { href: '/staff/risk', label: 'Risk', roles: F }, { href: '/staff/disputes', label: 'Disputes', roles: F },
    { href: '/staff/invoices', label: 'Invoices', roles: ['finance', 'sales'] }, { href: '/staff/money', label: 'Money', roles: F }, { href: '/staff/accounting', label: 'Accounting', roles: F }, { href: '/staff/model', label: 'Finance model', roles: F }, { href: '/staff/commissions', label: 'Commissions', roles: S }] },
  { title: 'Reports', items: [{ href: '/admin', label: 'Overview', roles: A }, { href: '/staff/dashboard', label: 'Dashboard', roles: S }, { href: '/admin/kpis', label: 'KPIs', roles: A }, { href: '/staff/scorecard', label: 'Scorecard' },
    { href: '/staff/activity', label: 'Activity' }, { href: '/staff/data-checks', label: 'Data checks' }, { href: '/admin/lens', label: 'Lens', roles: A }] },
  { title: 'Growth', items: [{ href: '/admin/seo', label: 'Search', roles: A }, { href: '/admin/growth', label: 'Growth', roles: A }, { href: '/admin/marketing', label: 'Marketing', roles: A }, { href: '/admin/staff-pages', label: 'Staff pages', roles: A }, { href: '/admin/deck', label: 'Investor deck', roles: A }, { href: '/admin/investors', label: 'Investors', roles: A }] },
  { title: 'Setup', items: [{ href: '/admin/settings', label: 'Settings', roles: A }, { href: '/admin/staff-access', label: 'Staff access', roles: A }, { href: '/admin/agents', label: 'Agent settings', roles: A }, { href: '/admin/reply-channels', label: 'Reply channels', roles: A }, { href: '/admin/api', label: 'API and connector', roles: A },
    { href: '/admin/health', label: 'Site health', roles: A }, { href: '/admin/self-healing', label: 'Self-healing', roles: A }, { href: '/admin/usage', label: 'Usage', roles: A }, { href: '/admin/guides', label: 'Guides and languages', roles: A }, { href: '/admin/academy', label: 'Academy setup', roles: A }] },
  { title: 'Help', items: [{ href: '/staff/alerts', label: 'Alerts', n: 'alerts' }, { href: '/staff/guide', label: 'Guide' }, { href: '/staff/academy', label: 'Academy' }, { href: '/staff/agents', label: 'Agents' }, { href: '/staff/account', label: 'My account' }, { href: '/staff/connect', label: 'Connect an assistant' }, { href: '/staff/bug-reports', label: 'My bug reports' }] }
];
export const may = (role: string, i: Item): boolean => !i.roles || role === 'admin' || i.roles.includes(role as Role);
export const menuFor = (role: string): Group[] => GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => may(role, i)) })).filter((g) => g.items.length);
/** The menu entry a page belongs to: its own, or the longest one it is under ("/staff/leads/<id>" is Leads). */
export function currentOf(path: string): string | null {
  if (/^\/staff\/(chats|unanswered)(\/|$)/.test(path)) return '/staff/inbox';   // the pages the inbox replaced (0174): alerts still name them
  const all = [...TOP, ...GROUPS.flatMap((g) => g.items)].map((i) => i.href);
  return all.filter((h) => path === h || (h !== '/staff' && h !== '/admin' && path.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0] ?? null;
}
/** Pages whose name holds the words typed, for the desk search. */
export const pagesLike = (role: string, q: string): Item[] => { const w = q.trim().toLowerCase(); return w.length < 2 ? [] : [...TOP, ...menuFor(role).flatMap((g) => g.items)].filter((i) => i.label.toLowerCase().includes(w)); };
const WHO: Record<string, string> = { sales: 'Sales', intake: 'Intake', finance: 'Finance' };
/** Who handles a portal link that this role may not open; null when the role may open it. */
export function handledBy(role: string, url: string): string | null {
  if (role === 'admin') return null;
  const at = currentOf(url.split(/[?#]/)[0] ?? '');
  const item = [...TOP, ...GROUPS.flatMap((g) => g.items)].find((i) => i.href === at);
  if (item && may(role, item)) return null;
  if (item) return WHO[item.roles?.[0] ?? ''] ?? 'An Admin';
  return url.startsWith('/admin') ? 'An Admin' : null;
}
