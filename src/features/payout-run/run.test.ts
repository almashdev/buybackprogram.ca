import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commissionPaid, mayApprove, mayLeaveOut, mayPutBack, mayTick, now, payTo, rhythm, rowState, sumOf, type Row, type Run, type View } from './run.ts';
import { payoutRunPage, statementPage, statementsPage } from '../mobile/modules/staff-ops-payrun.ts';
import { ADMIN_ACTIONS } from '../mobile/modules/staff-ops-admin.ts';
import { ACTIONS, MONEY_ACTIONS } from '../mobile/modules/staff-ops-shape.ts';
import type { Page } from '../mobile/modules/staff-ops-model.ts';
import type { StaffStatement } from '../partner-statements/doc.ts';

const row = (x: Partial<Row> = {}): Row => ({ id: 'r', kind: 'seller', cents: 20050, who: 'Robin Example', method: 'etransfer', pay_to: 'robin@example.test', reasons: ['BB-TEST01: iPhone 15'], state: 'in', why: null, by: null, reference: null, paid_at: null, url: '/staff/sales/x', blockers: [], mine: false, awx: null, ...x });
const run = (x: Partial<Run> = {}): Run => ({ id: 'u', week: '2026-12-28', status: 'open', made_at: '2026-12-28T12:00:00Z', made_by: null, prepared_id: null, prepared_by: null, prepared_at: null, approved_by: null, approved_at: null, done_at: null, closed_by: null, close_reason: null, in_count: 1, in_cents: 20050, paid_count: 0, paid_cents: 0, more: 0, kinds: { seller: { count: 1, cents: 20050 } }, rows: [row()], ...x });
const view = (u: Run | null, x: Partial<View> = {}): View => ({ me: 'me', role: 'finance', awx_on: false, day: 1, on: true, promise_hours: 24, due: { count: 1, cents: 20050 }, live: u?.id ?? null, run: u, past: [], ...x });
const acts = (p: Page) => p.blocks.flatMap((b) => (b.t === 'form' ? [b.act] : b.t === 'list' ? b.items.flatMap((i) => i.acts ?? []) : []));
// every action a page offers is one the server lets through, with each of its values, in the right table
const allowed = (p: Page) => { for (const a of acts(p)) { const t = a.money ? MONEY_ACTIONS : a.admin ? ADMIN_ACTIONS : ACTIONS; assert.ok(a.name in t, a.name); for (const k of [...Object.keys(a.values ?? {}), ...(a.fields ?? []).map((f) => f.key)]) assert.ok(k in t[a.name]!, `${a.name}.${k}`); } return acts(p).map((a) => a.name); };

test('only an Admin who did not prepare the run may approve it', () => {
  const u = run({ status: 'prepared', prepared_id: 'other' });
  assert.equal(mayApprove(view(u, { role: 'admin' }), u), true);
  assert.equal(mayApprove(view(u), u), false);
  assert.equal(mayApprove(view(u, { role: 'admin', me: 'other' }), u), false);
  assert.match(now(view(u, { me: 'other' }), u), /^You prepared it/);
});
test('a row is ticked off only after the approval, and never when Airwallex has it, it is blocked or it dropped out', () => {
  const u = run({ status: 'approved' });
  assert.equal(mayTick(u, row()), true);
  assert.equal(mayTick(run(), row()), false);
  assert.equal(mayTick(u, row({ awx: 'Airwallex has it: it is ticked off when it is paid' })), false);
  assert.equal(mayTick(u, row({ blockers: ['It changed'] })), false);
  for (const state of ['out', 'dropped', 'paid'] as const) assert.equal(mayTick(u, row({ state })), false);
  assert.equal(mayLeaveOut(u, row({ state: 'paid' })), false);
  assert.equal(mayPutBack(run(), row({ state: 'out' })), true);
  assert.equal(mayPutBack(u, row({ state: 'out' })), false);
});
test('the words of a row and of the page', () => {
  assert.equal(payTo(row()), 'Interac e-Transfer: robin@example.test');
  assert.equal(rowState(row({ state: 'dropped', why: 'The name changed' })), 'Dropped out, do not pay it. The name changed');
  assert.equal(rowState(row({ state: 'paid', paid_at: '2026-12-29T15:00:00Z', reference: 'CA1' })), 'Paid Dec 29, 2026, reference CA1');
  assert.match(rowState(row({ mine: true }), true), /drops out when you approve/);
  assert.equal(rowState(row({ mine: true })), '');
  assert.equal(sumOf(run()), 'Sellers: 1, $200.50');
  assert.match(rhythm(view(null, { day: 7 })), /every Sunday/);
  assert.match(now(view(run({ status: 'approved' })), run({ status: 'approved' })), /^Nothing is sent by itself/);
  assert.equal(commissionPaid(undefined), '');
  assert.equal(commissionPaid({ cents: 500, paid_at: null }), 'With the next payout run');
  assert.equal(commissionPaid({ cents: -500, paid_at: null }), 'Comes off the next months');
});
test('the app offers the same actions, and what pays asks for Face ID first', () => {
  assert.deepEqual(allowed(payoutRunPage(view(run()))), ['payout_run_out', 'payout_run_prepare', 'payout_run_start', 'payout_run_close']);
  const u = run({ status: 'prepared', prepared_id: 'other' });
  assert.ok(allowed(payoutRunPage(view(u, { role: 'admin' }))).includes('payout_run_approve'));
  assert.ok(!allowed(payoutRunPage(view(u))).includes('payout_run_approve'));
  const pay = acts(payoutRunPage(view(run({ status: 'approved' })))).find((a) => a.name === 'payout_run_pay');
  assert.equal(pay?.money, true);
  for (const k of ['payout_run_pay', 'payout_run_approve']) assert.ok(!(k in ACTIONS), k);
  assert.deepEqual(allowed(payoutRunPage(view(null))), ['payout_run_start']);
});
test('a statement in the app: two people, and a correction with a direction', () => {
  const s = { id: 's', me: 'me', status: 'draft', partner: 'Example Repair', partner_id: 'p', email: null, link: '/partner/x', month: '2026-12-01', earned_cents: 5000, correction_cents: -700, carried_cents: 0, waiting_cents: 0, net_cents: 4300, pay_cents: 4300, carried_out_cents: 0, min_cents: 2500, approved_at: null, paid_at: null, paid_ref: null,
    lines: [{ kind: 'correction', label: 'Correction: counted twice', on: '2026-12-20', cents: -700, why: null, correction: 'c', earning: null }], checked_by: null, checked_id: null, checked_at: null, approved_by: null, paid_by: null, void_reason: null, voided_at: null, my_correction: false, sales: {}, others: [] } as StaffStatement;
  assert.deepEqual(allowed(statementPage(s, 'finance', 'https://example.test')), ['partner_statement_check', 'partner_correction_drop', 'partner_correction_add']);
  const c = { ...s, status: 'checked' as const, checked_id: 'other', checked_by: 'Sam' };
  assert.ok(allowed(statementPage(c, 'admin', '')).includes('partner_statement_approve'));
  for (const x of [{ ...c, checked_id: 'me' }, { ...c, my_correction: true }]) assert.ok(!allowed(statementPage(x, 'admin', '')).includes('partner_statement_approve'));
  assert.ok(!allowed(statementPage(c, 'finance', '')).includes('partner_statement_approve'));
  assert.deepEqual(allowed(statementsPage({ me: 'me', min_cents: 2500, day: 3, totals: { draft: 0, checked: 0, to_pay_cents: 0 }, partners: [{ id: 'p', name: 'Example Repair' }], rows: [] }, 'open')), ['partner_statement_draft', 'partner_correction_add']);
});
