import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { deviceLinks } from './offers.ts';
import { TYPE_IDS } from '../seo/type-hub.ts';

// REQ-012: every public page ends with the full list of what we buy, linked. A page family that drops it fails here.
const SRC = new URL('../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, SRC), 'utf8');
/** Not for a seller: signed-in and private pages, the buying side (REQ-082), and the home page (it has a section for each offer). */
const SKIP = /^app\/(page\.tsx|(admin|staff|account|investor|sso|sign|sale|call|invoice|my-request|test|certificate|partner|shop|buy|own-page|p|sign-in|staff-restore|oauth|\[\.\.\.slug\])\/)/;
const pages = (readdirSync(new URL('app', SRC), { recursive: true }) as string[]).filter((f) => f === 'page.tsx' || f.endsWith('/page.tsx')).map((f) => `app/${f}`).filter((f) => !SKIP.test(f));

/** The file itself, or a page component it renders, draws the bar. */
function drawsBar(file: string, depth = 0): boolean {
  const s = read(file);
  if (/permanentRedirect\(/.test(s) && !/<\w/.test(s.split('export default')[1] ?? '')) return true; // only moves the visitor on
  if ((/<Page[\s>]/.test(s) && !/offers=\{false\}/.test(s)) || /<OfferBar/.test(s)) return true;
  return depth < 2 && [...s.matchAll(/from '@\/features\/seo\/(\w+)'/g)].some((m) => existsSync(new URL(`features/seo/${m[1]}.tsx`, SRC)) && drawsBar(`features/seo/${m[1]}.tsx`, depth + 1));
}

test('every public page family draws the offer bar', () => {
  assert.ok(pages.length > 50, `found ${pages.length} pages`);
  assert.deepEqual(pages.filter((p) => !drawsBar(p)), []);
});
test('the bar lists every device type, each with a page', () => {
  for (const lang of ['en', 'fr'] as const) {
    assert.deepEqual(deviceLinks(lang).map((d) => d.href), TYPE_IDS.map((id) => `/sell-${id}`));
    for (const d of deviceLinks(lang)) assert.ok(existsSync(new URL(`app${d.href}/page.tsx`, SRC)), d.href);
  }
  assert.match(read('components/OfferBar.tsx'), /deviceLinks\(lang\)/);
  assert.match(read('features/mobile/modules/public-build.ts'), /deviceLinks\(lang\)/);
  assert.match(read('components/Chrome.tsx'), /\{offers \? <OfferBar lang=\{offers\} \/> : null\}/);
});
