import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Owner rule: "available", never "free", for a time, a slot, a day, a device, a person or a lead. "Free" is for what costs nothing.
const THING = '(?:time|slot|day|date|hour|device|phone|tablet|laptop|unit|person|people|colleague|lead|somebody|someone|nobody|everybody|who|works and)s?';
const WRONG = [/\bfree[ -](?:time|slot|hour|appointment|day|device|person|people|colleague|lead)s?\b/i, new RegExp(`\\b${THING} (?:that )?(?:is|are|was|were|be|stays) (?:still |again |also )?free\\b(?! (?:of|from|to))`, 'i')];
const wrong = (s: string) => WRONG.some((w) => w.test(s));

test('the rule knows both meanings', () => {
  for (const s of ['Pick a free time', 'the next free slot', 'somebody who is free at that time', 'the lowest price that works and is free', 'This device is still free', 'No free times are set']) assert.ok(wrong(s), s);
  for (const s of ['The mailing label is free.', 'free courier pickup', 'A free or personal address', 'mail it free from Toronto', 'an available time', 'a device that is free of any loan']) assert.ok(!wrong(s), s);
});
test('no page, app screen, guide, email or new migration calls a time, a device or a person free', () => {
  const root = new URL('../../', import.meta.url).pathname, found: string[] = [];
  const read = (dir: string, take: (f: string) => boolean) => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const f = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== 'node_modules') read(f, take); }
      else if (take(f)) readFileSync(join(root, f), 'utf8').split('\n').forEach((l, i) => { if (wrong(l)) found.push(`${f}:${i + 1}`); });
    }
  };
  const code = (f: string) => /\.(tsx?|mjs|md|json)$/.test(f) && !f.endsWith('available-words.test.ts');
  for (const d of ['src', 'apps/buyback-native/src', 'emails/src', 'docs/guides/src']) read(d, code);
  // what is on main is never edited; what its functions say is changed by a later one (0186), and the made guides follow their source
  read('db/migrations', (f) => Number(/\/(\d{4})_/.exec(f)?.[1]) > 185 && !/learn_content/.test(f));
  assert.deepEqual(found, []);
});
