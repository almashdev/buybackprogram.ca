import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { editPhoto, SMALL_BYTES, smallPhoto } from './edit.ts';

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
test('the widget copy of a photo is small, upright and carries no camera data (REQ-120)', async () => {
  // noise is the hardest picture to make small; orientation 6 is a phone held upright
  const raw = Buffer.from(Uint8Array.from({ length: 1200 * 900 * 3 }, (_, i) => (i * 7919 + (i >> 3) * 104729) % 251));
  const src = await sharp(raw, { raw: { width: 1200, height: 900, channels: 3 } }).withExif({ IFD0: { Model: 'Example phone' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const out = await smallPhoto(new Uint8Array(src));
  assert.ok(out && out.length <= SMALL_BYTES, String(out?.length));
  const m = await sharp(Buffer.from(out)).metadata();
  assert.deepEqual([m.format, m.width, m.height, m.exif], ['jpeg', 192, 256, undefined]);
  assert.equal(await smallPhoto(new Uint8Array([1, 2, 3])), null);
});
