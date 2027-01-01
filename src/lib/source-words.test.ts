import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceName } from './source-words.ts';
test('a lead source reads as words, never as its code', () => {
  assert.deepEqual(['page:sam', 'unfinished_form', 'website', null].map(sourceName), ['Own page of sam', 'Unfinished form', 'Website', 'Not known']);
});
