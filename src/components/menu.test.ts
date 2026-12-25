import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { validateMenu } from '@almash/kit/site-menu/rules';
import type { MenuItem } from '@almash/kit/site-menu';
import { MENU, BUYER_SIDE } from './menu.ts';

const flat = (l: MenuItem[]): MenuItem[] => l.flatMap((i) => [i, ...flat(i.children ?? [])]);

test('the menu passes the kit rules and never links the buyer side (REQ-082)', () => assert.deepEqual(validateMenu(MENU, { forbid: BUYER_SIDE }), []));
test('every menu link has a page', () => {
  for (const i of flat(MENU)) { const p = i.href.split('#')[0] || '/'; assert.ok(existsSync(new URL(`../app${p === '/' ? '' : p}/page.tsx`, import.meta.url)), `${i.href} has no page`); }
});
test('the shell of the seller pages (header, footer) links nothing of the buyer side (REQ-082)', () => {
  const chrome = readFileSync(new URL('./Chrome.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(chrome, /['"`]\/(shop|buy)\b/);
});
