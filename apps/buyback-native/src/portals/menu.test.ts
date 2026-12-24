import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCAL } from '../routes.ts';
import { readFileSync } from 'node:fs';
import { ADMIN_MENU, PORTALS, PUBLIC_MENU, STAFF_MENU, groupsFor, portalsFor, startPortal, tabFor } from './menu.ts';

const parity = JSON.parse(String(readFileSync(new URL('../../parity.json', import.meta.url).pathname, 'utf8'))) as Record<string, string>;
const byId = (id: string) => PORTALS.find((p) => p.id === id)!;
test('at most five tabs and seven menu groups, for every role', () => {
  for (const p of PORTALS) assert.ok(p.tabs.length <= 5, p.id);
  for (const r of ['sales', 'intake', 'finance', 'admin']) assert.ok(groupsFor(STAFF_MENU, [r], byId(r)).length <= 6, r); // and "This phone"
  assert.ok(ADMIN_MENU.length <= 6 && PUBLIC_MENU.length <= 6);
});
test('every staff and Admin page of the site is a tab or a menu row', () => {
  const extra = ['/admin/staff-access', '/admin/usage', '/admin/kpis', '/admin/growth']; // the People and Reports tabs hold these
  const shown = new Set([...PORTALS.flatMap((p) => p.tabs.map((t) => t.path)), ...[...STAFF_MENU, ...ADMIN_MENU].flatMap((g) => g.items.map((i) => i.to)), ...extra]);
  const pages = Object.entries(parity).filter(([k, v]) => /^\/(staff|admin)(\/|$)/.test(k) && !k.includes('[') && !v.startsWith('none:')).map(([k]) => k);
  assert.deepEqual(pages.filter((p) => !shown.has(p)), []);
});
test('a menu row always has a native screen', () => {
  for (const to of [...PORTALS.flatMap((p) => p.tabs.flatMap((t) => (t.path ? [t.path] : []))), ...[...STAFF_MENU, ...ADMIN_MENU, ...PUBLIC_MENU].flatMap((g) => (g.items as Array<{ to: string }>).map((i) => i.to))]) assert.ok(LOCAL[to] ?? (parity[to] && !parity[to]!.startsWith('none:')), to);
});
test('roles decide the portals and where the app opens', () => {
  assert.deepEqual(portalsFor([]).map((p) => p.id), ['public']);
  assert.deepEqual(portalsFor(['seller', 'intake']).map((p) => p.id), ['public', 'intake']);
  assert.deepEqual(portalsFor(['admin']).map((p) => p.id), ['public', 'admin', 'sales', 'intake', 'finance']);
  assert.equal(startPortal([]), 'public'); assert.equal(startPortal(['seller']), 'public'); assert.equal(startPortal(['seller', 'finance']), 'finance'); assert.equal(startPortal(['admin']), 'admin');
});
test('Finance and Sales pages stay out of an Intake menu', () => {
  const to = groupsFor(STAFF_MENU, ['intake'], byId('intake')).flatMap((g) => g.items.map((i) => i.to));
  for (const p of ['/staff/payouts', '/staff/money', '/staff/leads', '/staff/commissions']) assert.ok(!to.includes(p), p);
  assert.ok(to.includes('/staff/shop')); assert.ok(!to.includes('/staff/intake'), 'a tab is not repeated');
});
test('a link to a tab of the open portal switches tab', () => {
  assert.equal(tabFor(byId('public'), '/#estimator')?.id, 'sell'); assert.equal(tabFor(byId('public'), '/account')?.id, 'account');
  assert.equal(tabFor(byId('sales'), '/staff/leads?scope=pool'), null); assert.equal(tabFor(byId('sales'), '/account'), null);
});
