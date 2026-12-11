import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterBlocks, firstForm, hasRows, initial, missing, payload, uploadBody, type Block } from './model.ts';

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
test('a PDF field is met by a file, or by a link when the form has a link box', () => {
  const pdf = { name: 'file', label: 'Choose a PDF', kind: 'pdf' as const }, link = { name: 'link_url', label: 'Link' }, title = { name: 'title', label: 'Title', required: true };
  assert.deepEqual(missing([title, pdf, link], { title: 'T', file: '', link_url: '' }), ['Choose a PDF']);
  assert.deepEqual(missing([title, pdf, link], { title: 'T', file: '', link_url: 'https://example.test/d' }), []);
  assert.deepEqual(missing([title, pdf, link], { title: 'T', file: '', link_url: '' }, true), []);
  assert.deepEqual(missing([pdf], { file: '' }), ['Choose a PDF']);
  assert.deepEqual(missing([pdf], { file: '' }, true), []);
});
test('the upload body carries the typed words and the file, never the link box or the file placeholder', () => {
  const act = { key: 'investor_save_document', label: 'Add', hidden: { item: 'd1' }, fields: [{ name: 'title', label: 'T' }, { name: 'file', label: 'F', kind: 'pdf' as const }, { name: 'link_url', label: 'L' }, { name: 'note', label: 'N' }] };
  assert.deepEqual(uploadBody(act, { title: 'Deck', file: '', link_url: 'https://example.test', note: '' }, 'deck.pdf', 'QUJD'), { item: 'd1', title: 'Deck', name: 'deck.pdf', data: 'QUJD' });
  assert.deepEqual(payload(act, { title: 'Deck', file: 'x', link_url: '', note: '' }), { item: 'd1', title: 'Deck', link_url: '', note: '' });
});
