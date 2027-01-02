import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeBase64, safeName } from './files-shape.ts';
import { PDF_SECONDS, checkPdf, readPdfWhat, signPdf } from './files-token.ts';

const SECRET = 'x'.repeat(40);
test('base64 bodies: only real base64 under the cap', () => {
  assert.deepEqual(Array.from(decodeBase64(Buffer.from('abc').toString('base64'), 10)!), [97, 98, 99]);
  assert.equal(decodeBase64('', 10), null);
  assert.equal(decodeBase64('not base64!', 10), null);
  assert.equal(decodeBase64(Buffer.from('abcdefghijkl').toString('base64'), 5), null);
  assert.equal(decodeBase64(42, 10), null);
});
test('file names are cleaned', () => {
  assert.equal(safeName('../../etc/pass wd.pdf', 'x'), '....etcpass wd.pdf');
  assert.equal(safeName('', 'document.pdf'), 'document.pdf');
  assert.equal(safeName('a'.repeat(200), 'x').length, 80);
});
test('what a person may ask for is only a month or an accounting view', () => {
  assert.deepEqual(readPdfWhat({ kind: 'statement', month: '2026-11-01' }), { k: 'statement', month: '2026-11-01' });
  assert.equal(readPdfWhat({ kind: 'statement', month: '2026-11-05' }), null);
  assert.equal(readPdfWhat({ kind: 'sale_file', id: '../x' }), null);
  assert.deepEqual(readPdfWhat({ kind: 'sale_file', id: '11111111-1111-4111-8111-111111111111' }), { k: 'sale_file', id: '11111111-1111-4111-8111-111111111111' });
  assert.equal(readPdfWhat({ kind: 'statement', month: '../x' }), null);
  assert.deepEqual(readPdfWhat({ kind: 'invoice', id: '11111111-1111-4111-8111-111111111111', version: 'draft' }), { k: 'invoice', id: '11111111-1111-4111-8111-111111111111', version: 'draft' });
  assert.equal(readPdfWhat({ kind: 'invoice', id: 'x' }), null);
  assert.deepEqual(readPdfWhat({ kind: 'accounting', view: 'tb', from: '2026-01-01', to: 'junk', account: '1010', extra: 1 }), { k: 'accounting', view: 'tb', from: '2026-01-01', account: '1010' });
  assert.equal(readPdfWhat({ kind: 'accounting', view: 'a b' }), null);
  assert.equal(readPdfWhat({ kind: 'other' }), null);
  assert.equal(readPdfWhat(null), null);
});
test('a file link is bound to one person and file, and ends', () => {
  const t0 = 1_700_000_000_000, what = { k: 'statement' as const, month: '2026-11-01' };
  const t = signPdf('staff-1', what, SECRET, t0)!;
  assert.deepEqual(checkPdf(t, SECRET, t0 + 1000), { staffId: 'staff-1', what });
  assert.equal(checkPdf(t, SECRET, t0 + (PDF_SECONDS + 1) * 1000), null);
  assert.equal(checkPdf(t, 'y'.repeat(40), t0 + 1000), null);
  const [body, mac] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ s: 'staff-2', w: what, e: Math.floor(t0 / 1000) + 600 })).toString('base64url');
  assert.equal(checkPdf(`${forged}.${mac}`, SECRET, t0 + 1000), null);
  assert.equal(checkPdf(`${body}.${mac}.x`, SECRET, t0 + 1000), null);
  assert.equal(checkPdf(null, SECRET), null);
  assert.equal(signPdf('s', what, 'short'), null);
  assert.equal(checkPdf(t, 'short', t0), null);
});
