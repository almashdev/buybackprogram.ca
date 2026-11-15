import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdBlocks } from './md.ts';

test('headings, lists and bold become blocks; HTML stays text', () => {
  const b = mdBlocks('## Before you start\n\nOpen **Settings** now.\n\n1. One\n2. Two\n\n- a\n- b\n\n<script>x</script>');
  assert.deepEqual(b.map((x) => x.kind), ['h2', 'p', 'ol', 'ul', 'p']);
  assert.deepEqual(b[1], { kind: 'p', parts: [{ text: 'Open ', bold: false }, { text: 'Settings', bold: true }, { text: ' now.', bold: false }] });
  assert.equal(b[4]!.kind === 'p' && b[4]!.parts[0]!.text, '<script>x</script>');
});
