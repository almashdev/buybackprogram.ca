import test from 'node:test';
import assert from 'node:assert/strict';
import { isView, ledgerCsv, ledgerTables } from './ledger.ts';

test('the trial balance adds up both columns', () => {
  const t = ledgerTables({ view: 'tb', rows: [{ code: '1010', name: 'Bank account', debit_cents: 5000, credit_cents: 20000 }, { code: '1200', name: 'Device inventory', debit_cents: 15000, credit_cents: 0 }] }, true);
  assert.deepEqual(t[0]?.rows.at(-1), ['', 'Total', '150.00', '150.00']);
});
test('a CSV keeps every table and guards formula cells', () => {
  const csv = ledgerCsv([{ title: 'T', head: ['a'], rows: [['=1+1'], ['-12.50']] }]);
  assert.match(csv, /'=1\+1/);
  assert.match(csv, /\n-12\.50/);
});
test('only known views', () => { assert.equal(isView('tax'), true); assert.equal(isView('x'), false); });
