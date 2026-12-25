import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { GROUPS, TOP, currentOf, handledBy, menuFor, pagesLike } from './menu.ts';

test('each role has a short menu: at most 9 rows, and no page twice', () => {
  for (const [role, max] of [['admin', 9], ['sales', 7], ['intake', 6], ['finance', 6]] as const) assert.ok(TOP.length + menuFor(role).length <= max, `${role} has ${TOP.length + menuFor(role).length}`);
  const all = GROUPS.flatMap((g) => g.items.map((i) => i.href));
  assert.equal(new Set(all).size, all.length);
});
test('a role never sees the pages of another role', () => {
  const hrefs = (r: string) => menuFor(r).flatMap((g) => g.items.map((i) => i.href));
  assert.ok(!hrefs('intake').includes('/staff/payouts') && !hrefs('sales').includes('/staff/payouts') && !hrefs('finance').includes('/staff/leads'));
  for (const r of ['sales', 'intake', 'finance']) assert.ok(!hrefs(r).some((h) => h.startsWith('/admin')));
  assert.ok(hrefs('admin').includes('/staff/payouts') && hrefs('admin').includes('/staff/intake') && hrefs('admin').includes('/admin/settings'));
});
test('every entry is a page that exists', () => {
  for (const i of [...TOP, ...GROUPS.flatMap((g) => g.items)]) assert.ok(existsSync(`src/app${i.href}/page.tsx`) || existsSync(`src/app/staff/(sales)${i.href.replace('/staff', '')}/page.tsx`), i.href);
});
test('a record page belongs to its list', () => {
  assert.equal(currentOf('/staff/leads/abc'), '/staff/leads'); assert.equal(currentOf('/staff'), '/staff'); assert.equal(currentOf('/admin/market-prices'), '/admin/market-prices');
  assert.equal(currentOf('/staff/search'), null);
  assert.deepEqual(pagesLike('intake', 'pay'), []); assert.ok(pagesLike('finance', 'pay').some((i) => i.href === '/staff/payouts'));
});
test('a link a role may not open names who handles it', () => {
  assert.equal(handledBy('intake', '/staff/leads/abc'), 'Sales'); assert.equal(handledBy('intake', '/staff/payouts?view=approve'), 'Finance');
  assert.equal(handledBy('sales', '/staff/identity'), 'Finance'); assert.equal(handledBy('intake', '/admin/settings'), 'An Admin');
  assert.equal(handledBy('intake', '/staff/sales/abc'), null); assert.equal(handledBy('admin', '/staff/payouts'), null); assert.equal(handledBy('sales', '/staff/leads'), null);
});
