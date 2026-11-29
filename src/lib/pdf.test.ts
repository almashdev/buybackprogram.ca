import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textPdf } from './pdf.ts';

test('the certified copy is a well-formed PDF whose cross-reference table points at its objects', () => {
  const body = Array.from({ length: 120 }, (_, i) => `Line ${i + 1}: the seller declares that the device is theirs to sell (and signs).`).join('\n');
  const bytes = textPdf('Certified copy, sale BB-TEST01', body, ['Fingerprint', 'abc123']);
  const s = Buffer.from(bytes).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  const xref = Number(/startxref\n(\d+)/.exec(s)![1]);
  assert.equal(s.slice(xref, xref + 4), 'xref');
  const offsets = [...s.slice(xref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`, `object ${i + 1}`));
  assert.ok((s.match(/\/Type \/Page /g) ?? []).length >= 3, 'long text flows onto more pages');
  assert.ok(s.includes('(Line 1: the seller declares that the device is theirs to sell \\(and signs\\).) Tj'), 'brackets are escaped');
  assert.deepEqual(textPdf('t', 'same', ['f']), textPdf('t', 'same', ['f']), 'the same text gives the same bytes');
});
