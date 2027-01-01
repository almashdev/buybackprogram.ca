import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dayMonth, longDate, longWhen, shortDay, shortWhen } from './dates.ts';

test('dates are written in Toronto time with our own words', () => {
  assert.equal(longDate('2026-11-14'), 'November 14, 2026');
  assert.equal(dayMonth('2026-09-03T15:00:00Z'), 'September 3');
  assert.equal(shortWhen('2026-11-14T20:05:00Z'), 'Nov 14, 3:05 p.m.');
  assert.equal(longWhen('2026-11-14T05:00:00Z'), 'November 14, 12:00 a.m.');
  assert.equal(shortWhen(null), '');
  assert.equal(longDate('not a date'), '');
  assert.ok(!/[\u202f\u00a0]/.test(shortWhen('2026-11-14T20:05:00Z')));
});

test('9 p.m. in Toronto is still that day, also where the server clock says tomorrow', () => {
  for (const t of ['2026-12-01T02:00:00Z', '2026-07-02T01:00:00+00:00']) {
    const day = t.startsWith('2026-12') ? ['Nov 30, 2026', 'November 30, 2026'] : ['Jul 1, 2026', 'July 1, 2026'];
    assert.deepEqual([shortDay(t), longDate(t)], day);
  }
});

// A time cut to ten characters is the server's day (UTC): from 7 or 8 in the evening it says tomorrow. This keeps the cut out.
// A sitemap may keep it: a search engine reads the day as UTC.
test('no page or server file cuts a time to its day', () => {
  const root = new URL('../', import.meta.url);
  const bad = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|sitemap/.test(f))
    .flatMap((f) => readFileSync(new URL(f, root), 'utf8').split('\n').map((l, i) => ({ at: `${f}:${i + 1}`, l })))
    .filter(({ l }) => /(_at\)?|At|createTime( \?\? '')?\)?|toISOString\(\))\??\.slice\(0, 10\)/.test(l) && !/done_at\)\.slice/.test(l)).map((x) => x.at);
  assert.deepEqual(bad, []);
});
