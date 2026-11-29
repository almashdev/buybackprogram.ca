import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearDuplicates, pageWords, signature, similarity } from './near-duplicate.ts';

const words = (seed: number, n = 300) => Array.from({ length: n }, (_, i) => `w${(i * 7919 + seed * 104729) % 5003}`).join(' ');
test('the same text is identical, unrelated text is far apart', () => {
  const a = signature(words(1).split(' ')), b = signature(words(2).split(' '));
  assert.equal(similarity(a, a), 1);
  assert.ok(similarity(a, b) < 0.1);
});
test('a page that only swaps a place name is a near-duplicate', () => {
  const body = (place: string) => `<main><h1>Sell your iPhone 13 in ${place}</h1><p>${words(3)}</p><p>Mail it from ${place} with a prepaid label.</p></main>`;
  const pairs = nearDuplicates(new Map([['/sell/iphone-13/toronto', body('Toronto')], ['/sell/iphone-13/ottawa', body('Ottawa')], ['/worth/ipad', `<main>${words(9)}</main>`]]));
  assert.equal(pairs.length, 1);
  assert.deepEqual([pairs[0]!.a, pairs[0]!.b], ['/sell/iphone-13/toronto', '/sell/iphone-13/ottawa']);
});
test('only the main content counts', () => {
  assert.deepEqual(pageWords('<header>menu</header><main><p>Hello <b>there</b></p><script>x()</script></main><footer>f</footer>'), ['hello', 'there']);
});
test('a tool beside the content (an aside, such as the quote form) does not count', () => {
  assert.deepEqual(pageWords('<main><p>Offer</p><aside><h2>Get a quote</h2><select><option>iPhone 13</option></select></aside></main>'), ['offer']);
});
