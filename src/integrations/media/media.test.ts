import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { editPhoto } from './edit.ts';

test('touch-ups are plain image processing and keep a JPEG out', async () => {
  const src = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#777777' } }).jpeg().toBuffer();
  for (const kind of ['clean', 'light', 'straighten']) {
    const out = await editPhoto(new Uint8Array(src), 'image/jpeg', kind);
    assert.equal(out.type, 'image/jpeg');
    const m = await sharp(Buffer.from(out.bytes)).metadata();
    assert.ok((m.width ?? 0) > 0 && m.format === 'jpeg');
    if (kind === 'straighten') assert.equal(m.width, m.height);
  }
});
test('a non-image is refused', async () => {
  await assert.rejects(() => editPhoto(new Uint8Array([1, 2, 3]), 'text/plain', 'clean'));
});
