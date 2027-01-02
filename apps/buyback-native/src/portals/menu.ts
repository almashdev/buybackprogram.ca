// Portals, tabs and the More menus as plain data (no React Native import), so the rules are tested under node --test: every page a
// role may open is one or two taps away, at most five tabs and at most seven groups. The database still decides who may do what.
import type { IconName } from '../icons';

export type StaffRole = 'sales' | 'intake' | 'finance' | 'admin';
export const STAFF: StaffRole[] = ['sales', 'intake', 'finance', 'admin'];
export const isStaff = (roles: string[]) => roles.some((r) => (STAFF as string[]).includes(r));
/** `badge` names a count of GET /staff/today shown on the tab. */
export type Tab = { id: string; label: string; icon: IconName; path?: string; badge?: 'leads' | 'inbox' | 'bench' | 'payouts' | 'ids' | 'alerts' };
export type Portal = { id: string; label: string; role: string; about: string; icon: IconName; tabs: Tab[] };
const more: Tab = { id: 'more', label: 'More', icon: 'grid' };

export const PORTALS: Portal[] = [
  { id: 'public', label: 'BuyBack', role: 'public', about: 'Sell a device, shop and your account', icon: 'tag', tabs: [
    { id: 'sell', label: 'Sell', icon: 'tag', path: '/' }, { id: 'devices', label: 'Devices', icon: 'phone', path: '/devices' }, { id: 'shop', label: 'Shop', icon: 'bag', path: '/shop' },
    { id: 'account', label: 'Account', icon: 'user', path: '/account' }, more] },
  { id: 'admin', label: 'Admin', role: 'admin', about: 'Overview, people, reports and settings', icon: 'settings', tabs: [
    { id: 'overview', label: 'Overview', icon: 'home', path: '/admin' }, { id: 'reports', label: 'Reports', icon: 'chart' }, { id: 'people', label: 'People', icon: 'users' },
    { id: 'settings', label: 'Settings', icon: 'settings', path: '/admin/settings' }, more] },
  { id: 'sales', label: 'Sales', role: 'sales', about: 'Leads, chats and offers', icon: 'inbox', tabs: [
    { id: 'today', label: 'Today', icon: 'home', path: '/staff' }, { id: 'leads', label: 'Leads', icon: 'inbox', path: '/staff/leads', badge: 'leads' }, { id: 'inbox', label: 'Inbox', icon: 'chat', path: '/staff/inbox', badge: 'inbox' },
    { id: 'sales', label: 'Sales', icon: 'tag', path: '/staff/sales' }, more] },
  { id: 'intake', label: 'Intake', role: 'intake', about: 'Receive, inspect and send back', icon: 'box', tabs: [
    { id: 'intake', label: 'Bench', icon: 'box', path: '/staff/intake', badge: 'bench' }, { id: 'sales', label: 'Sales', icon: 'tag', path: '/staff/sales' }, { id: 'todo', label: 'To do', icon: 'todo', path: '/staff/todos' },
    { id: 'alerts', label: 'Alerts', icon: 'bell', path: '/staff/alerts', badge: 'alerts' }, more] },
  { id: 'finance', label: 'Finance', role: 'finance', about: 'Payouts, ID checks and money', icon: 'money', tabs: [
    { id: 'payouts', label: 'Payouts', icon: 'send', path: '/staff/payouts', badge: 'payouts' }, { id: 'ids', label: 'ID checks', icon: 'shield', path: '/staff/identity', badge: 'ids' }, { id: 'money', label: 'Money', icon: 'money', path: '/staff/money' },
    { id: 'disputes', label: 'Disputes', icon: 'flag', path: '/staff/disputes' }, more] },
  { id: 'investor', label: 'Investor', role: 'investor', about: 'Updates and documents', icon: 'trend', tabs: [
    { id: 'overview', label: 'Overview', icon: 'home', path: '/investor' }, { id: 'updates', label: 'Updates', icon: 'bell', path: '/investor/updates' }, { id: 'documents', label: 'Documents', icon: 'doc', path: '/investor/documents' }] }
];

/** The portals these roles may open. An Admin also works in every staff portal; an investor portal needs an investor sign-in. */
export const portalsFor = (roles: string[]): Portal[] => PORTALS.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'investor'));
/** Where the app opens: staff on their own portal, an investor on theirs, everyone else on the customer side. */
export function startPortal(roles: string[]): string {
  const own = ['admin', 'sales', 'intake', 'finance', 'investor'].find((r) => roles.includes(r));
  return own && !(own === 'investor' && roles.includes('seller')) ? own : 'public';
}
/** The tab of this portal that already shows a site path (a hash is allowed, a query is not), so a link switches tab instead of stacking the page twice. */
export function tabFor(p: Portal | undefined, to: string): Tab | null {
  if (!p || to.includes('?')) return null;
  const path = '/' + (to.split('#')[0] ?? '').split('/').filter(Boolean).join('/');
  return p.tabs.find((t) => t.path === path) ?? null;
}

export type MenuItem = { to: string; label: string; icon: IconName; roles: StaffRole[] };
export type MenuGroup = { title: string; items: MenuItem[] };
const any: StaffRole[] = STAFF, S: StaffRole[] = ['sales', 'admin'], F: StaffRole[] = ['finance', 'admin'];
/** Every staff page, in groups of the work it belongs to, with the roles the website shows it to. */
export const STAFF_MENU: MenuGroup[] = [
  { title: 'Work', items: [{ to: '/staff/search', label: 'Find anything', icon: 'search', roles: any }, { to: '/staff', label: 'Today', icon: 'home', roles: any }, { to: '/staff/todos', label: 'To do', icon: 'todo', roles: any }, { to: '/staff/alerts', label: 'Alerts', icon: 'bell', roles: any }, { to: '/staff/activity', label: 'Activity', icon: 'pulse', roles: any }] },
  { title: 'Customers', items: [{ to: '/staff/leads', label: 'Leads', icon: 'inbox', roles: S }, { to: '/staff/calls', label: 'Calls', icon: 'phone', roles: S }, { to: '/staff/business', label: 'Business', icon: 'users', roles: S }, { to: '/staff/outreach', label: 'Outreach', icon: 'send', roles: S }, { to: '/staff/inbox', label: 'Inbox', icon: 'chat', roles: S }, { to: '/staff/quotes', label: 'Quotes', icon: 'doc', roles: S }, { to: '/staff/reviews', label: 'Reviews and bonus codes', icon: 'star', roles: S }, { to: '/staff/my-page', label: 'My page', icon: 'user', roles: S }] },
  { title: 'Sales and devices', items: [{ to: '/staff/sales', label: 'Sales', icon: 'tag', roles: any }, { to: '/staff/documents', label: 'Documents to sign', icon: 'doc', roles: any }, { to: '/staff/intake', label: 'Intake', icon: 'box', roles: ['intake', 'admin'] }, { to: '/staff/shop', label: 'Shop', icon: 'bag', roles: ['intake', 'sales', 'admin'] }, { to: '/staff/data-checks', label: 'Data checks', icon: 'todo', roles: any }, { to: '/staff/prices', label: 'Price table', icon: 'money', roles: S }, { to: '/staff/market-prices', label: 'Market prices', icon: 'trend', roles: S }] },
  { title: 'Money', items: [{ to: '/staff/payouts', label: 'Payouts', icon: 'send', roles: F }, { to: '/staff/payout-run', label: 'Payout run', icon: 'todo', roles: F }, { to: '/staff/partner-statements', label: 'Partner statements', icon: 'doc', roles: F }, { to: '/staff/identity', label: 'ID checks', icon: 'shield', roles: F }, { to: '/staff/risk', label: 'Risk', icon: 'flag', roles: F }, { to: '/staff/invoices', label: 'Invoices', icon: 'doc', roles: ['finance', 'sales', 'admin'] }, { to: '/staff/money', label: 'Money', icon: 'money', roles: F }, { to: '/staff/accounting', label: 'Accounting', icon: 'book', roles: F }, { to: '/staff/disputes', label: 'Disputes', icon: 'flag', roles: F }, { to: '/staff/model', label: 'Finance model', icon: 'chart', roles: F }] },
  { title: 'Numbers', items: [{ to: '/staff/dashboard', label: 'Dashboard', icon: 'chart', roles: S }, { to: '/staff/visitors', label: 'Live visitors', icon: 'pulse', roles: S }, { to: '/staff/live-map', label: 'Live map', icon: 'map', roles: S }, { to: '/staff/commissions', label: 'Commissions', icon: 'money', roles: S }, { to: '/staff/scorecard', label: 'Scorecard', icon: 'star', roles: any }] },
  { title: 'Learn and help', items: [{ to: '/staff/academy', label: 'Academy', icon: 'book', roles: any }, { to: '/staff/guide', label: 'Guide', icon: 'help', roles: any }, { to: '/staff/bug-reports', label: 'Bug reports', icon: 'flag', roles: any }, { to: '/staff/agents', label: 'Agents', icon: 'chat', roles: any }, { to: '/staff/account', label: 'My account', icon: 'user', roles: any }, { to: '/staff/connect', label: 'Connect an assistant', icon: 'chat', roles: any }] }
];
export const ADMIN_MENU: MenuGroup[] = [
  { title: 'Marketing', items: [{ to: '/admin/marketing', label: 'Marketing', icon: 'trend', roles: ['admin'] }, { to: '/admin/seo', label: 'Search', icon: 'search', roles: ['admin'] }, { to: '/admin/lens', label: 'Lens', icon: 'pulse', roles: ['admin'] }, { to: '/admin/market-prices', label: 'Market prices', icon: 'money', roles: ['admin'] }, { to: '/admin/staff-pages', label: 'Staff pages', icon: 'users', roles: ['admin'] }] },
  { title: 'Site and connections', items: [{ to: '/admin/health', label: 'Site health', icon: 'pulse', roles: ['admin'] }, { to: '/admin/self-healing', label: 'Self-healing', icon: 'shield', roles: ['admin'] }, { to: '/admin/agents', label: 'Agent settings', icon: 'chat', roles: ['admin'] }, { to: '/admin/reply-channels', label: 'Reply channels', icon: 'chat', roles: ['admin'] }, { to: '/admin/api', label: 'API and connector', icon: 'switch', roles: ['admin'] }] },
  { title: 'Guides and training', items: [{ to: '/admin/guides', label: 'Guides and languages', icon: 'book', roles: ['admin'] }, { to: '/admin/academy', label: 'Academy setup', icon: 'star', roles: ['admin'] }] },
  { title: 'Investors', items: [{ to: '/admin/investors', label: 'Investors', icon: 'users', roles: ['admin'] }, { to: '/admin/deck', label: 'Investor deck', icon: 'doc', roles: ['admin'] }] }
];
/** The groups a person sees, without the pages that already are tabs of the portal they are in. */
export function groupsFor(menu: MenuGroup[], roles: string[], portal?: Portal): MenuGroup[] {
  const tabs = new Set((portal?.tabs ?? []).map((t) => t.path));
  return menu.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.some((r) => roles.includes(r)) && !tabs.has(i.to)) })).filter((g) => g.items.length > 0);
}

/** The tabs that are a list or a menu: in a wide window the page of a row opens beside them. The account tab is one only for a signed-in seller. */
const LISTS = new Set(['/devices', '/shop', '/staff/leads', '/staff/inbox', '/staff/sales', '/staff/intake', '/staff/todos', '/staff/alerts', '/staff/payouts', '/staff/disputes']);
export const isList = (t: Tab, roles: string[]) => (t.path === '/account' ? roles.includes('seller') : t.path ? LISTS.has(t.path) : t.id === 'more');
/** The list a page belongs to, when this person may open that list: "/staff/leads/12" stands beside "/staff/leads". */
export function listOf(to: string, roles: string[]): string | null {
  if (/^\/staff\/inbox\?c=/.test(to)) return mayOpen('/staff/inbox', roles) ? '/staff/inbox' : null;
  const m = /^(\/staff\/(?:leads|sales|disputes|documents|invoices|partner-statements|bug-reports|academy)|\/account\/sales|\/guides|\/blog|\/notes|\/events|\/shop)\/[^/?#]+$/.exec(to.split(/[?#]/)[0]!);
  if (!m) return null;
  if (m[1] === '/account/sales') return roles.includes('seller') ? '/account' : null;
  const row = STAFF_MENU.flatMap((g) => g.items).find((i) => i.to === m[1]);
  return !m[1]!.startsWith('/staff/') || row?.roles.some((r) => roles.includes(r)) ? m[1]! : null;
}

export type Link = { to: string; label: string; icon: IconName };
/** The customer side's More tab: the site's footer links, in groups. */
export const PUBLIC_MENU: Array<{ title: string; items: Link[] }> = [
  { title: 'Selling', items: [{ to: '/how-it-works', label: 'How it works', icon: 'help' }, { to: '/business', label: 'Sell for a business', icon: 'users' }, { to: '/compare', label: 'Sell or trade in?', icon: 'switch' }, { to: '/in', label: 'Where we buy', icon: 'map' }, { to: '/cancellation', label: 'Cancel a sale', icon: 'close' }] },
  { title: 'Read', items: [{ to: '/guides', label: 'Guides', icon: 'book' }, { to: '/blog', label: 'Blog', icon: 'doc' }, { to: '/notes', label: 'Notes', icon: 'doc' }, { to: '/events', label: 'Events', icon: 'flag' }, { to: '/fr', label: 'Français', icon: 'chat' }] },
  { title: 'Help', items: [{ to: '/app/chat', label: 'Chat with us', icon: 'chat' }, { to: '/faq', label: 'Questions and answers', icon: 'help' }, { to: '/contact', label: 'Contact', icon: 'phone' }, { to: '/search', label: 'Search', icon: 'search' }] },
  { title: 'About', items: [{ to: '/about', label: 'About us', icon: 'home' }, { to: '/careers', label: 'Careers', icon: 'users' }, { to: '/buy', label: 'Used devices in stock', icon: 'bag' }, { to: '/privacy', label: 'Privacy policy', icon: 'shield' }, { to: '/terms', label: 'Terms of use', icon: 'doc' }] }
];
/** Whether a link in a list leads to a page this person may open. A to-do for the whole team can name an Admin page: others see it without a dead end. */
export function mayOpen(to: string, roles: string[]): boolean {
  const p = to.split(/[?#]/)[0]!; if (roles.includes('admin')) return true;
  if (/^\/admin(\/|$)/.test(p)) return false;
  const row = STAFF_MENU.flatMap((g) => g.items).filter((i) => p === i.to || p.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
  return !row || row.roles.some((r) => roles.includes(r));
}
