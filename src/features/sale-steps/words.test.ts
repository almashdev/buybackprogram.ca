import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expensesCsv, paidWords, receiptWords, type Expense } from '../expenses/words.ts';
import { fieldTime, fixLine, historyLine, lastStep, open, shut, type Step } from './words.ts';

const step = (o: Partial<Step>): Step => ({ step: 'received', name: 'Received', at: '2027-01-02T15:30:00Z', last: false, closed: null, stays: null, ...o });
test('only the last step carries the undo, and a closed step is not offered', () => {
  const steps = [step({}), step({ step: 'inspected', name: 'Inspected', last: true })];
  assert.equal(lastStep(steps)!.step, 'inspected');
  assert.equal(shut(steps), null);
  const no = steps.map((s) => ({ ...s, closed: 'An Admin can change it now.' }));
  assert.deepEqual([open(no).length, lastStep(no), shut(no), shut([])], [0, null, 'An Admin can change it now.', null]);
});
test('a correction and an undone step read as what happened, not as the step', () => {
  const f = { at: '2027-01-02T15:30:00Z', by: 'Pat Example', undo: true, name: 'Received', reason: 'Wrong sale', was: null, now: null };
  assert.match(fixLine(f), /Pat Example undid "Received"\. Why: Wrong sale$/);
  assert.match(fixLine({ ...f, undo: false, was: '2027-01-02T15:30:00Z', now: '2027-01-01T15:30:00Z' }), /changed the time of "Received" from Jan 2.* to Jan 1/);
  assert.match(historyLine({ to: 'label_sent', at: f.at, by: 'Pat Example', undone: 'received' }, { label_sent: 'Label sent', received: 'Received' }), /: Received undone, back to label sent \(Pat Example\)$/);
  assert.equal(fieldTime('2027-01-02T03:05:00Z'), '2027-01-01T22:05');
});
test('the expenses file says who paid and what the receipt is, and runs no formula', () => {
  const e: Expense = { id: 'e1', spent_on: '2026-12-01', category: 'Rent', gl: '5100', amount_cents: 120000, vendor: '=cmd', note: null, tax_cents: 13805, receipt: null, no_receipt_why: null, paid_by: null, mine: false, paid_back_on: null, paid_back_by: null };
  assert.equal(expensesCsv([e]).split('\n')[1], "2026-12-01,5100,Rent,'=cmd,,1200.00,138.05,The company,,missing");
  assert.equal(paidWords({ ...e, paid_by: 'Pat Example' }), 'Pat Example, not paid back yet');
  assert.equal(receiptWords({ receipt: null, no_receipt_why: 'Bank fee' }), 'none: Bank fee');
});
