import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offerList } from './offers.ts';
import { BUYER_SIDE } from '../../components/menu.ts';

const on = { dropoff_enabled: true, events_on: true, bulk_min_devices: 10 };
test('the bar holds every offer once, in both languages, with a short label (REQ-012)', () => {
  for (const lang of ['en', 'fr'] as const) {
    const l = offerList(on, lang);
    assert.deepEqual(l.map((o) => o.id), ['one', 'several', 'business', 'broken', 'send', 'alerts', 'bonus', 'events']);
    assert.equal(new Set(l.map((o) => o.href)).size, l.length, 'each offer has its own link');
    for (const o of l) { assert.ok(o.label.length <= 28 && o.hint.length <= 36, `${o.label}: ${o.hint}`); assert.doesNotMatch(`${o.label} ${o.hint}`, /\$|[\u2013\u2014]/); }
  }
});
test('an offer that is switched off is not shown', () => {
  const l = offerList({ ...on, dropoff_enabled: false, events_on: false });
  assert.equal(l.some((o) => o.id === 'events'), false); assert.equal(l.find((o) => o.id === 'send')!.label, 'By mail');
});
test('the bar never links the buying side (REQ-082)', () => { for (const o of offerList(on)) for (const re of BUYER_SIDE) assert.doesNotMatch(o.href, re); });
