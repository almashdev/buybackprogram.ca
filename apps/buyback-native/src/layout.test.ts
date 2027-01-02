import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeAt, BAR, besideTop, panes, sideTabs } from './layout.ts';

const none = { left: 0, right: 0 }, duo = { left: 0, right: 84 };
test('a folded Duo, a tall open Duo, a window beside another app and a phone are one column with the tabs below', () => {
  for (const [w, h, i] of [[466, 678, duo], [669, 951, none], [469, 669, none], [402, 874, none], [320, 568, none]] as const) {
    assert.equal(sideTabs(w, h), false, String(w)); assert.equal(panes(w, i, 0).split, false, String(w));
  }
});
test('an open Duo shows a list and a page that meet at the fold', () => {
  assert.equal(sideTabs(951, 669), true);
  const tab = panes(951, duo, BAR), page = panes(951, duo, 0);
  assert.ok(tab.split && page.split);
  assert.equal(BAR + tab.list, 476); assert.equal(page.list, 476);
});
test('an iPad shows both, standing or lying; a phone on its side keeps one column when there is no room', () => {
  for (const [w, h] of [[1032, 1376], [1376, 1032], [834, 1194]] as const) { assert.ok(sideTabs(w, h)); const p = panes(w, none, BAR); assert.ok(p.split); assert.ok(p.list >= 300 && p.list <= 400); }
  assert.equal(panes(844, { left: 47, right: 47 }, BAR).split, false);
});
test('the count on a tab leaves its icon readable', () => {
  // the left edge of the count, measured from the right edge of the icon's box (24 wide at the side, 31 below)
  for (const side of [true, false]) for (const n of [3, 16, 120]) { const b = badgeAt(n, side); assert.ok(b.minWidth + b.end <= (side ? 10 : 15), `${n} ${side}`); }
});
test('the list beside a page starts below the bar, and right below the no-signal line when that has made the room', () => {
  assert.equal(besideTop(true, false, 98), 98);
  assert.equal(besideTop(true, true, 98), 0);
  assert.equal(besideTop(false, false, 98), 0);
});
