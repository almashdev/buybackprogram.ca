import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layBar, planFor, unnamed } from '@almash/kit/src/native-app/bar-map.ts';
import { BAR_MAP } from './bar-map.ts';
import { PORTALS } from './portals/menu.ts';
import { LOCAL } from './routes.ts';

const parity = JSON.parse(String(readFileSync(new URL('../parity.json', import.meta.url).pathname, 'utf8'))) as Record<string, string>;
const tabs = PORTALS.flatMap((p) => p.tabs.map((t) => `${p.id}:${t.id}`));
const pages = [...Object.entries(parity).filter(([, v]) => !v.startsWith('none:')).map(([k]) => k), ...Object.keys(LOCAL), '/app/pdf'];

test('every tab and every page has its buttons on purpose', () => {
  assert.deepEqual(unnamed(BAR_MAP, [...tabs, ...pages.filter((p) => p !== '/[...slug]')]), []);
});
test('what the old header had is still in sight: the portal switch, To do and Alerts for staff, Search and Updates for a seller', () => {
  for (const t of tabs) assert.deepEqual(planFor(BAR_MAP, { tab: t }).lead, ['portals'], t);
  const sight = (tab: string, has: string[]) => layBar(planFor(BAR_MAP, { tab }), (k) => has.includes(k), true).main;
  for (const t of tabs.filter((x) => /^(admin|sales|finance):/.test(x) || x === 'intake:intake')) for (const k of ['todo', 'alerts']) assert.ok(sight(t, ['primary', 'todo', 'alerts', 'search']).includes(k), `${t} ${k}`);
  for (const t of tabs.filter((x) => x.startsWith('public:'))) assert.deepEqual(sight(t, ['call', 'search', 'alerts']), ['call', 'search', 'alerts'], t);
});
test('staff are never offered to call our own line, and customers never see a staff button', () => {
  const all = (p: { lead?: string[]; main: string[]; more?: string[] }) => [...(p.lead ?? []), ...p.main, ...(p.more ?? [])];
  for (const [k, plan] of Object.entries(BAR_MAP)) {
    if (/^(\/staff|\/admin|admin:|sales:|intake:|finance:)/.test(k)) assert.ok(!all(plan).includes('call'), k);
    else if (k !== 'tab') for (const b of ['todo', 'bug', 'callthem']) assert.ok(!all(plan).includes(b), `${k} ${b}`);
  }
});
