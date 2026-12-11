import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterBlocks, firstForm, hasRows, initial, missing, payload, type Block } from './model.ts';

const blocks: Block[] = [{ t: 'card', title: 'A', blocks: [{ t: 'rows', empty: '', rows: [{ title: 'Alpha', lines: ['one'] }, { title: 'Beta', lines: ['Two'] }] }, { t: 'form', id: 'f', act: { key: 'x', label: 'Go', fields: [] } }] }, { t: 'card', title: 'B', blocks: [{ t: 'rows', empty: '', rows: [{ title: 'Gamma' }] }] }];
test('search keeps matching rows and drops empty cards', () => {
  const r = filterBlocks(blocks, 'two');
  assert.equal(r.length, 1); assert.match(JSON.stringify(r), /Beta/); assert.doesNotMatch(JSON.stringify(r), /Gamma/);
  assert.equal(filterBlocks(blocks, ' ').length, 2);
});
test('first form and rows', () => { assert.equal(firstForm(blocks)?.id, 'f'); assert.ok(hasRows(blocks)); assert.equal(hasRows([{ t: 'p', text: 'x' }]), false); });
test('form values, missing fields and payload', () => {
  const fields = [{ name: 'a', label: 'A', required: true }, { name: 'b', label: 'B', kind: 'bool' as const, value: true }, { name: 'c', label: 'C', kind: 'pick' as const, options: [{ value: 'x', label: 'X' }] }, { name: 'n', label: 'N', kind: 'number' as const, value: 3 }];
  const v = initial(fields);
  assert.deepEqual(v, { a: '', b: true, c: 'x', n: '3' });
  assert.deepEqual(missing(fields, v), ['A']);
  assert.deepEqual(payload({ key: 'setting_set', label: 'Save', hidden: { key: 'k' }, fields: [fields[3]!] }, v), { key: 'k', n: 3 });
  assert.deepEqual(payload({ key: 'other', label: 'S', fields: [fields[3]!] }, v), { n: '3' });
});
