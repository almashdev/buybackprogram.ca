import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// almash REQ-009: the mark inboxes show beside BuyBack mail (BIMI) is the brand mark as SVG Tiny PS: version 1.2,
// baseProfile tiny-ps, a title, a square viewBox, a solid background, and nothing active or external.
const svg = readFileSync(new URL('../../public/brand/buyback-bimi.svg', import.meta.url), 'utf8');
test('the BIMI logo is SVG Tiny PS', () => {
  assert.match(svg, /version="1\.2"/);
  assert.match(svg, /baseProfile="tiny-ps"/);
  assert.match(svg, /<title>BuyBack Program<\/title>/);
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  assert.ok(vb && vb[1] === vb[2], 'square viewBox');
  assert.match(svg, /<rect width="\d+" height="\d+" fill="#[0-9a-f]{6}"\/>/, 'a solid background');
  assert.doesNotMatch(svg, /<(script|image|style|a|foreignObject|animate|set|use)\b|\son[a-z]+=|href=|url\(|<!ENTITY/i);
  assert.ok(Buffer.byteLength(svg) < 32 * 1024, 'under 32 KB');
});
