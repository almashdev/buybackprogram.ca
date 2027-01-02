import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandedPdf, textPdf } from './pdf.ts';
import { certCode } from './wipe.ts';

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

const raw = (u: Uint8Array) => Buffer.from(u).toString('latin1');
const cert = (n: number) => brandedPdf({ title: 'Data-wipe certificate', intro: 'Intro.', facts: [['Sale', 'BB-TEST01']], head: ['No.', 'Device', 'IMEI or serial', 'How', 'Date', 'By'], widths: [28, 150, 88, 100, 82, 68],
  rows: Array.from({ length: n }, (_, i) => [String(i + 1), 'Test Phone (large) 128GB', 'IMEI ending 1234', 'Factory reset, checked', 'December 24, 2026', 'Intake staff']), notes: ['Not covered: none.'], check: { url: 'https://example.test/certificate/X', text: 'Check it', qr: [[true, false], [false, true]] } });

test('every object in a PDF is where its cross-reference table says', () => {
  for (const pdf of [cert(1), cert(60), textPdf('T', 'Body', ['F'])]) {
    const s = raw(pdf), at = Number(/startxref\n(\d+)/.exec(s)![1]);
    assert.equal(s.slice(at, at + 4), 'xref');
    const offs = [...s.slice(at).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offs.forEach((o, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, o), `object ${i + 1}`));
  }
});
test('a bulk certificate runs over pages, with every device and the check code on each page', () => {
  const s = raw(cert(60));
  const pages = Number(/\/Count (\d+)/.exec(s)![1]);
  assert.ok(pages >= 2);
  assert.equal(s.split('(Factory reset,) Tj').length - 1 + s.split('(Factory reset, checked) Tj').length - 1, 60);
  assert.equal(s.split('(https://example.test/certificate/X) Tj').length - 1, pages);
  assert.ok(s.includes('Test Phone \\(large\\)'));
});
test('a certificate code is read however it was typed', () => {
  assert.equal(certCode('4f7a 09c2 11ab ffee'), '4F7A-09C2-11AB-FFEE');
  assert.equal(certCode('4F7A-09C2'), null);
});
test('a branded page without a check has no QR code and keeps the letter of an accent', () => {
  const t = Buffer.from(brandedPdf({ title: 'Invoice INV-1001', intro: 'Intro.', facts: [['To', 'Zo\u00eb \u0141 Test']], head: ['For'], widths: [300], rows: [['Repair']], notes: [] })).toString('latin1');
  assert.match(t, /\(Zoe \? Test\)/); assert.ok(!t.includes('undefined') && !/ re\n.* re\n.* re\n.* re\n.* re\n.* re\nf/.test(t));
});
