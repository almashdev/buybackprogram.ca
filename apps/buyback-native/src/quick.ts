import type { QuickAction } from '@almash/kit/native-app/glance';
// The app icon's long-press menu, for the first of the person's roles in this list. Every page is one of the app's own (glance.test.ts checks that).
const a = (id: string, title: string, symbol: string, path: string): QuickAction => ({ id, title, symbol, path });
const todos = a('todos', 'To do', 'checklist', '/staff/todos'), sales = a('sales', 'Sales', 'tag', '/staff/sales');
export const QUICK: ReadonlyArray<readonly [string, readonly QuickAction[]]> = [
  ['admin', [a('today', 'Today', 'house', '/staff'), a('leads', 'Leads', 'tray', '/staff/leads'), a('payouts', 'Payouts', 'paperplane', '/staff/payouts'), todos]],
  ['sales', [a('leads', 'Leads', 'tray', '/staff/leads'), a('chats', 'Chats', 'bubble.left', '/staff/chats'), sales, todos]],
  ['intake', [a('bench', 'Bench', 'shippingbox', '/staff/intake'), sales, todos]],
  ['finance', [a('payouts', 'Payouts', 'paperplane', '/staff/payouts'), a('ids', 'ID checks', 'person.text.rectangle', '/staff/identity'), a('money', 'Money', 'dollarsign.circle', '/staff/money'), todos]],
  ['seller', [a('account', 'Your sales', 'iphone', '/account'), a('updates', 'Updates', 'bell', '/account/updates'), a('devices', 'Sell a device', 'plus.circle', '/devices')]],
  ['investor', [a('investor', 'Overview', 'house', '/investor'), a('updates', 'Updates', 'bell', '/investor/updates'), a('documents', 'Documents', 'doc.text', '/investor/documents')]],
  ['public', [a('devices', 'Sell a device', 'plus.circle', '/devices'), a('shop', 'Shop', 'bag', '/shop'), a('account', 'Your account', 'person', '/account')]]
];
/** What a call that the site accepted (or a new seller sign-in) means for the widget: read it again now, within the minute, or not at all. */
export function glanceAfter(who: string, path: string): 'now' | 'soon' | null {
  if (/\/(glance|push)(\/|$)/.test(path)) return null;
  // the seller answered an offer, signed, or chose how to be paid
  if (who === 'seller') return /^\/seller\/(sales\/|(profile|bank|sign-in)$)/.test(path) ? 'now' : 'soon';
  return who === 'staff' ? 'soon' : null;
}
