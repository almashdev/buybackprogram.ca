import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SCHEMA_MARKER } from './schema-marker.ts';

test('the schema marker equals the newest migration', () => {
  const files = readdirSync(new URL('../../db/migrations', import.meta.url)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  assert.equal(SCHEMA_MARKER, files.at(-1)!.slice(0, 4));
});
test('migration numbers have no gap and no repeat', () => {
  const nums = readdirSync(new URL('../../db/migrations', import.meta.url)).filter((f) => f.endsWith('.sql')).map((f) => Number(f.slice(0, 4))).sort((a, b) => a - b);
  assert.deepEqual(nums, nums.map((_, i) => i + 1));
});
