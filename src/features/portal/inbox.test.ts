import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { INBOX_TABS } from '@almash/kit/inbox';
import { currentOf } from './menu.ts';

test('the tab that portal.css hides in the inbox is the one of the mail set aside, and it is the last', () => {
  assert.equal(INBOX_TABS.at(-1)?.[0], 'aside');
  assert.match(readFileSync('src/app/portal.css', 'utf8'), /\.aki-list > \.aki-tabs button:last-child \{ display: none; \}/);
});
test('the pages the inbox replaced lead to it, and belong to it in the menu', () => {
  for (const p of ['/staff/chats', '/staff/chats/5d0105cc-0000-4000-8000-000000000001', '/staff/unanswered']) assert.equal(currentOf(p), '/staff/inbox');
  for (const [f, to] of [['chats/page.tsx', "'/staff/inbox'"], ['chats/[id]/page.tsx', '/staff/inbox?c=chat:${id}'], ['unanswered/page.tsx', "'/staff/inbox'"], ['(sales)/leads/page.tsx', "'/staff/inbox?view=aside'"]] as const) assert.ok(readFileSync(`src/app/staff/${f}`, 'utf8').includes(to), f);
});
