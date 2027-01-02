import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shapeFiles } from './seller-files-shape.ts';

const T = 'a'.repeat(40);
test('a signed sale links its bill of sale; a bulk sale with a statement links that too', () => {
  assert.deepEqual(shapeFiles({ token: T, signed: { name: 'x' }, kind: 'single' }, 'https://x.test'), { bulk: false, bill: `https://x.test/sale/${T}/bill-of-sale`, statement: null, certificate: null, replaced: {} });
  assert.equal(shapeFiles({ token: T, signed: {}, kind: 'single', certificate: { code: 'x' } }, 'https://x.test')?.certificate, `https://x.test/sale/${T}/certificate`);
  assert.equal(shapeFiles({ token: T, signed: {}, kind: 'bulk', statement: {} }, 'https://x.test')?.statement, `https://x.test/sale/${T}/statement`);
});
test('an unsigned sale has no bill, and a bad token or missing sale is null', () => {
  assert.equal(shapeFiles({ token: T, signed: null, kind: 'single' }, 'https://x.test')?.bill, null);
  assert.equal(shapeFiles({ token: 'bad', signed: {}, kind: 'single' }, 'https://x.test'), null);
  assert.equal(shapeFiles(null, 'https://x.test'), null);
});
test('a copy that was signed again keeps its own link', () => {
  assert.deepEqual(shapeFiles({ token: T, signed: null, replaced: [{ id: 'c1' }], kind: 'single' }, 'https://x.test')?.replaced, { c1: `https://x.test/sale/${T}/bill-of-sale?copy=c1` });
});
