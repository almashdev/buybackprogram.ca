import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cells, companiesCsv } from './csv.ts';
import { COLUMNS, batchTitle, blockWords, paceWords, statusWord, type State } from './words.ts';

const state: State = { block: null, open_now: true, per_day: 10, from_hour: 9, until_hour: 17, follow_days: 5, batch_max: 25, today: 2 };
test('a list is read with commas, semicolons or tabs, quotes and a file mark', () => {
  assert.deepEqual(cells('a,b\n"x, y","say ""hi"""\r\n\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
  for (const s of [';', '\t']) assert.deepEqual(cells(`a${s}b\n1,5${s}2`), [['a', 'b'], ['1,5', '2']]);
  const r = companiesCsv(`\uFEFF${COLUMNS}\nbulk,"Example, Inc",Toronto,inc.example.test,info@inc.example.test,inc.example.test/contact,2027-01-02,Many phones`, true);
  assert.deepEqual(r, { ok: true, rows: [{ no_refusal: true, kind: 'bulk', company: 'Example, Inc', place: 'Toronto', website: 'inc.example.test', email: 'info@inc.example.test', found_url: 'inc.example.test/contact', found_on: '2027-01-02', fits: 'Many phones' }] });
});
test('a list without its columns says which are missing', () => {
  assert.deepEqual(companiesCsv('company,email\nX,info@x.example.test', true), { ok: false, message: 'The first row must name the columns. Missing: kind, place, why.' });
  assert.equal(companiesCsv('', true).ok, false);
});
test('the screen says why nothing leaves, or the pace', () => {
  assert.equal(blockWords(state), null);
  for (const [b, w] of [['off', /switched off/], ['address', /mailing address is empty/], ['limit', /limit is 0/]] as const) assert.match(blockWords({ ...state, block: b })!, w);
  assert.equal(paceWords(state), '2 of 10 emails today. They go Monday to Friday, 9 am to 5 pm. A company gets three at most, 5 days or more apart.');
  assert.match(paceWords({ ...state, open_now: false }), /: not now\./);
});
test('states and counts in plain words', () => {
  assert.equal(statusWord({ status: 'writing', queued: true, sent: 1 }), 'Email queued'); assert.equal(statusWord({ status: 'writing', queued: false, sent: 1 }), 'Written to, 1 of 3'); assert.equal(statusWord({ status: 'writing', queued: false, sent: 0 }), 'Approved');
  assert.equal(batchTitle({ kind: 'partner', companies: 1, people: null }), '1 shop that buys devices'); assert.equal(batchTitle({ kind: 'bulk', companies: 3, people: null }), '3 companies with many devices');
});
