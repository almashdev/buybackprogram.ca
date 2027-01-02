import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endsLine, endView, partnerNotice, signMissing, termsLine, termsView, type TermsState } from './words.ts';

const T: TermsState = { version: 2, wait: true, again: true, asked_on: 'January 2', sign_by: 'January 16, 2027', late: false, copies: [{ version: 1, name: 'Lee Example', at: '2026-12-01T15:00:00Z' }], title: 'Partner program terms', body: 'Words', sha256: 'a' };
test('a changed version names the day, and keeps the signed copy', () => {
  const v = termsView({ active: true, terms: T }, 'https://x.test', 'ab')!;
  assert.match(v.sign!.why, /changed.*Sign by January 16, 2027/);
  assert.deepEqual(v.copies[0], { label: 'Download version 1 (PDF)', line: 'Version 1, signed by Lee Example on December 1, 2026', url: 'https://x.test/partner/ab/terms?v=1' });
  assert.match(termsView({ active: true, held_cents: 1550, terms: { ...T, late: true } }, '', 'ab')!.sign!.why, /held until you sign.*\$15\.50 waits/);
  assert.equal(termsView({ active: true, terms: null }, '', 'ab'), null);
  assert.equal(termsView({ active: true, terms: { ...T, wait: false } }, '', 'ab')!.sign, null);
});
test('ending: offered once, with the notice', () => {
  assert.match(endView({ active: true, end_days: 14 })!.text, /14 days/);
  assert.equal(endView({ active: true, ends_on: 'January 16, 2027' }), null);
  assert.match(partnerNotice({ active: false, ends_on: 'January 16, 2027' })!, /ended.*still paid/);
  assert.match(partnerNotice({ active: false })!, /paused/);
  assert.equal(partnerNotice({ active: true }), null);
  assert.equal(endsLine({ active: true, ends_on: 'January 16, 2027' }), 'Last day January 16, 2027');
});
test('the list says who still signs', () => {
  assert.deepEqual(termsLine({ active: true, terms: T }), { text: 'version 2: to sign by January 16', tone: 'warm' });
  assert.equal(termsLine({ active: true, terms: { ...T, wait: false } })!.tone, 'ok');
  assert.equal(termsLine({ active: true, terms: null }), null);
  assert.equal(termsLine({ active: false, terms: { ...T, copies: [] } }), null);
  assert.equal(termsView({ active: false, terms: T }, '', 'ab')!.sign, null);
  assert.ok(termsView({ active: false, held_cents: 500, terms: T }, '', 'ab')!.sign);
});
test('what is missing stands beside the button', () => {
  assert.deepEqual(signMissing({ name: 'Lee', title: '', agree: false }).length, 3);
  assert.deepEqual(signMissing({ name: 'Lee Example', title: 'Owner', agree: true }), []);
});
