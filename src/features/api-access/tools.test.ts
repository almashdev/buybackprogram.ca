import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, doorArgs, fileIds, listEntry, swapFiles, whyMissing } from './tools.ts';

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
test('0192: a message to a seller asks why no agent can send it, and the database never gets that line', () => {
  assert.deepEqual(TOOLS.filter((t) => t.why).map((t) => t.name), ['sale_message_send', 'chat_reply']);
  for (const t of TOOLS) assert.equal((listEntry(t).inputSchema.required as string[]).includes('why_not_agent'), !!t.why, t.name);
  const t = TOOLS.find((x) => x.name === 'chat_reply')!, a = { id: ID, body: 'Yes, we buy tablets.' };
  assert.match(whyMissing(t, a)!, /^Nothing was sent/); assert.match(whyMissing(t, { ...a, why_not_agent: 'I want to' })!, /20 characters/);
  assert.equal(whyMissing(t, { ...a, why_not_agent: 'They asked for the owner by name.' }), null);
  assert.deepEqual(doorArgs(t, { ...a, why_not_agent: 'They asked for the owner by name.' }), a);
  assert.equal(whyMissing(TOOLS.find((x) => x.name === 'todo_close')!, {}), null);
});
