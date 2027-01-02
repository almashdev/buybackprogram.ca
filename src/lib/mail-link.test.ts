import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openAddress, sealAddress } from './mail-link.ts';

test('the link of an email opens for its own address only, and shows no address', () => {
  const t = sealAddress('a-secret', 'Robin@example.test');
  assert.equal(openAddress('a-secret', t), 'robin@example.test');
  assert.equal(t, sealAddress('a-secret', 'robin@example.test')); // the same link each time
  assert.doesNotMatch(Buffer.from(t, 'base64url').toString('latin1'), /robin|example/i);
  assert.equal(openAddress('another', t), null);
  const b = Buffer.from(t, 'base64url'); b[b.length - 1]! ^= 1;
  for (const bad of [b.toString('base64url'), '', 'bad.token', t.slice(0, 30)]) assert.equal(openAddress('a-secret', bad), null);
});
