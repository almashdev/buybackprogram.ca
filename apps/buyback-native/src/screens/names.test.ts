import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The parts register their screens by name in one table. Two screens with one name means one of them silently shows the other's page
// (the public Shop once opened the staff Shop), so a name may be registered once, and every mapped name must be registered.
const here = new URL('.', import.meta.url).pathname;
const files = (readdirSync(here, { recursive: true }) as unknown as string[]).map(String).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
const names = files.flatMap((f) => [...String(readFileSync(here + f, 'utf8')).matchAll(/Screens: Record<string, ScreenComponent> = \{([^}]*)\}/g)].flatMap((m) => m[1]!.split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('...'))));
test('every screen name is registered once', () => { assert.ok(names.length > 60); assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []); });
test('every screen in parity.json is registered', () => {
  const map = JSON.parse(String(readFileSync(`${here}../../parity.json`, 'utf8'))) as Record<string, string>;
  assert.deepEqual([...new Set(Object.values(map))].filter((v) => !v.startsWith('none:') && !names.includes(v)), []);
});
