import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, fileIds, listEntry, swapFiles } from './tools.ts';

const ID = '11111111-2222-4333-8444-555555555555';
test('0066: the evidence reads are read-only door calls', () => {
  for (const n of ['comms_get', 'id_checks_list', 'tax_records', 'sale_photos']) {
    const t = TOOLS.find((x) => x.name === n)!;
    assert.equal(t.write, false); assert.equal(t.call, 'staff_read');
    assert.equal(listEntry(t).annotations.readOnlyHint, true);
  }
});
test('0066: file references become links, everything else is kept', () => {
  const v = { images: [{ kind: 'id_front', file: { _file: ID } }], bad: { _file: 'x' } };
  assert.deepEqual(fileIds(v), [ID]);
  assert.deepEqual(swapFiles(v, { [ID]: 'https://example.test/f' }), { images: [{ kind: 'id_front', file: { link: 'https://example.test/f', expires_in_minutes: 10 } }], bad: { _file: 'x' } });
});
