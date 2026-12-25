import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quickItems } from '@almash/kit/native-app/glance';
import { appPath } from './links.ts';
import { mayOpen } from './portals/menu.ts';
import { glanceAfter, QUICK } from './quick.ts';
import { resolve, type ParityMap } from './routes.ts';

const read = (f: string) => String(readFileSync(new URL(f, import.meta.url).pathname, 'utf8'));
const parity = JSON.parse(read('../parity.json')) as ParityMap;
/** The app's own screen for an address; the catch-all "not found" page is none. */
const screen = (path: string) => { const r = resolve(parity, path); return r && r.screen !== 'CatchAll' ? r : null; };

test('every quick action opens a screen the role may open, at most four a role', () => {
  for (const [role, list] of QUICK) {
    assert.ok(list.length > 0 && list.length <= 4, role);
    for (const q of list) { assert.ok(screen(q.path), `${role}: ${q.path}`); assert.ok(mayOpen(q.path, [role]), `${role} may not open ${q.path}`); }
  }
});
test('staff who also sell get their work list, a visitor the public one', () => {
  assert.equal(quickItems(QUICK, ['seller', 'intake'], 'ios')[0]!.params.path, '/staff/intake');
  assert.equal(quickItems(QUICK, ['seller'], 'ios')[0]!.id, 'account');
  assert.equal(quickItems(QUICK, [], 'android')[0]!.id, 'devices');
});
test('a seller\'s own step is on the widget at once, other work within the minute, alert and widget calls never', () => {
  for (const p of ['/seller/sales/a/act', '/seller/profile', '/seller/bank', '/seller/sign-in']) assert.equal(glanceAfter('seller', p), 'now', p);
  assert.equal(glanceAfter('staff', '/staff/devices/a/test/save'), 'soon');
  for (const p of ['/seller/glance', '/seller/glance/card', '/seller/push', '/staff/push/test']) assert.equal(glanceAfter(p.split('/')[1]!, p), null, p);
  assert.equal(glanceAfter('public', '/glance/forget'), null);
});

// The map says what each event shows on a phone and the page a tap opens; almash-notification-map holds it to the registry. That check takes
// the catch-all "page not found" for a screen, so here each address must be a screen of its own.
type Ev = { roles: string[]; channels: string[]; surfaces: string[]; opens: string | Record<string, string> | null; why?: string };
const events = (JSON.parse(read('../../../docs/notifications/map.json')) as { events: Record<string, Ev> }).events;
const registry = [...read('../../../docs/notifications/registry.md').matchAll(/^\| `([a-z0-9_]+)` \| (\w+) /gm)].map((m) => ({ code: m[1]!, to: m[2]! }));
const at = (o: Ev['opens']) => (o === null ? [] : typeof o === 'string' ? [o] : Object.values(o)).map((p) => p.replace(/:id/g, 'a1'));
test('every event of the registry is in the map, opens a screen of the app or says why not', () => {
  assert.ok(registry.length > 90);
  for (const { code, to } of registry) {
    const e = events[code]; assert.ok(e, `${code} is not in docs/notifications/map.json`);
    assert.ok(to.startsWith('staff') ? e.roles.every((r) => ['sales', 'intake', 'finance', 'admin'].includes(r)) : e.roles.join() === to, `${code}: ${e.roles.join()} is not ${to}`);
    if (e.opens === null) assert.ok(e.why, code);
  }
  for (const [code, e] of Object.entries(events)) for (const p of at(e.opens)) assert.ok(screen(p), `${code}: no screen for ${p}`);
});
test('a staff alert opens a page each of its roles may open', () => {
  for (const [code, e] of Object.entries(events)) for (const r of e.roles.filter((x) => ['sales', 'intake', 'finance', 'admin'].includes(x))) for (const p of at(e.opens)) assert.ok(mayOpen(p, [r]), `${code}: ${r} may not open ${p}`);
});
test('a widget, a card and a quick action are links of the app', () => {
  assert.equal(appPath('buyback://account/sales/a1'), '/account/sales/a1');
  assert.equal(appPath('buyback://staff'), '/staff');
  const words = read('../../../src/features/mobile/glance-view.ts');
  const paths = [...new Set([...words.matchAll(/[`'](\/(?:account|staff)[a-z\/-]*)(\$\{[^}]+\})?[`']/g)].map((m) => m[1]! + (m[2] ? 'a1' : '')))];
  assert.ok(paths.length >= 8, paths.join());
  for (const p of paths) assert.ok(screen(p), p);
});
