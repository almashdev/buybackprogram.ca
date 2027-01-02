import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { moneyKeys } from './keyboards.ts';

const dir = new URL('../../../src/features/mobile/modules/', import.meta.url).pathname;
test('an amount that may be below zero opens keys with a minus', () => {
  assert.equal(moneyKeys('Amount in dollars (minus for money to recover)'), 'numbers-and-punctuation');
  assert.equal(moneyKeys('New price in dollars'), 'decimal-pad');
});
test('no time or date is a number field: those keys have no colon and no dash', () => {
  const found: string[] = [];
  for (const file of readdirSync(dir).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) {
    const s = readFileSync(dir + file, 'utf8');
    for (const m of s.matchAll(/\b(?:f|text)\('\w+', (?:'([^']*)'|"([^"]*)"|`([^`]*)`), (?:'(?:int|money|cents)'|\{ kind: '(?:number|money)')/g)) found.push(m[1] ?? m[2] ?? m[3]!);
  }
  assert.ok(found.length > 30, `only ${found.length} number fields read`);
  for (const l of found) assert.doesNotMatch(l, /\b(time|date|hour|o'clock|opens|closes)\b|\d:\d\d/i, l);
});
test('one tap works while the keyboard is up: every scrolling part of ours says so', () => {
  const src = new URL('./', import.meta.url).pathname; let n = 0;
  for (const file of readdirSync(src, { recursive: true }).map(String).filter((x) => x.endsWith('.tsx'))) {
    for (const m of readFileSync(src + file, 'utf8').matchAll(/<(?:ScrollView|FlatList|SectionList|KitList|GlideScroll)(?:<\w+>)? [^\n]*/g)) { n++; assert.match(m[0], /keyboardShouldPersistTaps="handled"|\{\.\.\.same\}/, `${file}: ${m[0].slice(0, 90)}`); }
  }
  assert.ok(n >= 5, `only ${n} read`);
});
