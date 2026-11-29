import test from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, qrSvgPath } from './qr.ts';

const finder = (m: boolean[][], x0: number, y0: number) => [0, 1, 2, 3, 4, 5, 6].every((i) => m[y0]![x0 + i] && m[y0 + 6]![x0 + i] && m[y0 + i]![x0] && m[y0 + i]![x0 + 6]) && m[y0 + 3]![x0 + 3] === true && m[y0 + 1]![x0 + 1] === false;
test('a test link fits a small code with its three corner marks and timing lines', () => {
  const m = qrMatrix('https://buybackprogram.ca/test/0123456789abcdef0123456789abcdef');
  assert.equal(m.length, 37); // version 5
  assert.ok(finder(m, 0, 0) && finder(m, m.length - 7, 0) && finder(m, 0, m.length - 7));
  for (let i = 8; i < m.length - 8; i++) { assert.equal(m[6]![i], i % 2 === 0); assert.equal(m[i]![6], i % 2 === 0); }
  assert.equal(m[m.length - 8]![8], true); // the dark module
});
test('the size grows with the text and a too long text is refused', () => {
  assert.equal(qrMatrix('hi').length, 21);
  assert.equal(qrMatrix('y'.repeat(200)).length, 57);
  assert.throws(() => qrMatrix('y'.repeat(400)), /too long/);
});
test('the same text always gives the same code, and the SVG carries the quiet zone', () => {
  const a = qrSvgPath('https://example.test/test/abc'), b = qrSvgPath('https://example.test/test/abc');
  assert.equal(a.d, b.d);
  assert.equal(a.size, qrMatrix('https://example.test/test/abc').length + 8);
  assert.ok(a.d.startsWith('M4,4h1v1h-1z'));
});
