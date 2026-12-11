import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { checkRedirects, retiredPath } from '@almash/kit/src/seo/removed-pages.ts';
import { DIR, placeIndex } from './world.ts';
import { retiredSlug } from './retired.ts';

// REQ-031 / platform REQ-101: a place the grid cut answers one permanent redirect to its nearest served place, never a chain.
const rows = loadWorldPlaces(DIR).all();
const served = (s: string) => placeIndex().bySlug.has(s);

test('a Canadian neighbourhood goes to its province and a foreign town to its state or province', () => {
  const hood = rows.find((r) => r.country === 'CA' && r.feature === 'neighbourhood')!;
  assert.equal(served(hood.slug), false);
  assert.ok(served(retiredSlug(hood.slug)!));
  assert.equal(retiredSlug('france-new-aquitaine-blaye'), 'france-new-aquitaine');
});

test('served and unknown slugs are untouched and no redirect is a chain', () => {
  for (const s of ['canada', 'canada-ontario', 'canada-ontario-toronto', 'not-a-place-at-all']) assert.equal(retiredSlug(s), null, s);
  const map: Record<string, string> = {};
  for (const r of rows.filter((x) => !served(x.slug)).slice(0, 3000)) { const p = `/offer/iphone-13/in/${r.slug}`; const to = retiredPath(p, retiredSlug); if (to) map[p] = to; }
  assert.ok(Object.keys(map).length > 1000);
  assert.deepEqual(checkRedirects(map, (t) => served(t.split('/').pop()!)), []);
});
