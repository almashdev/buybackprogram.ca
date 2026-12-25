import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpener, JUST_MS, whenInFront } from './opener.ts';

test('a page asked for while the app starts or is locked opens once it can, the newest one, once', () => {
  const o = createOpener(), got: string[] = [];
  o.take('/account'); o.take('/account/sales/a');
  const off = o.attach((p) => got.push(p));
  assert.deepEqual(got, ['/account/sales/a']);
  o.take('/staff/leads/b'); assert.deepEqual(got, ['/account/sales/a', '/staff/leads/b']);
  off(); o.take('/staff/payouts'); assert.equal(got.length, 2);
  o.attach((p) => got.push(p)); assert.deepEqual(got.slice(2), ['/staff/payouts']);
  o.attach((p) => got.push(p)); assert.equal(got.length, 3);
});
test('a tap that brings the app back a moment before Face ID covers it opens again after the unlock, an old page does not', () => {
  let t = 1_000; const o = createOpener(() => t), got: string[] = [];
  let off = o.attach((p) => got.push(p));
  o.take('/account/sales/a'); t += 300; o.locking(); assert.equal(got.length, 1); off();
  off = o.attach((p) => got.push(p)); assert.deepEqual(got, ['/account/sales/a', '/account/sales/a']);
  t += JUST_MS; o.locking(); off();
  o.attach((p) => got.push(p)); assert.equal(got.length, 2);
  o.locking(); o.take('/staff/todos'); assert.equal(got.length, 2, 'a tap while it locks waits too');
  o.attach((p) => got.push(p)); assert.equal(got[2], '/staff/todos');
});
test('the app waits for the front, also when the change falls before the listener is there', () => {
  const app = (first: string, onAdd?: (a: { currentState: string }) => void) => {
    const ls = new Set<() => void>();
    const a = { currentState: first, addEventListener: (_: 'change', l: () => void) => { onAdd?.(a); ls.add(l); return { remove: () => { ls.delete(l); } }; }, to(s: string) { a.currentState = s; ls.forEach((l) => l()); }, get listeners() { return ls.size; } };
    return a;
  };
  let n = 0; const run = () => { n++; };
  const front = app('active'); whenInFront(front, run); assert.equal(n, 1); front.to('background'); front.to('active'); assert.equal(n, 1); assert.equal(front.listeners, 0);
  const behind = app('background'); whenInFront(behind, run); behind.to('inactive'); assert.equal(n, 1); behind.to('active'); assert.equal(n, 2);
  whenInFront(app('background', (a) => { a.currentState = 'active'; }), run); assert.equal(n, 3);
  const stopped = app('background'); whenInFront(stopped, run)(); stopped.to('active'); assert.equal(n, 3);
});
