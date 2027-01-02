// What the app may ask the database to do on the staff pages, and how its values are shaped. Pure: unit tested without a
// database. Each name is one staff_do action the website's forms already call (the database checks the role, as on the site).
import { amountText } from '@almash/kit/native-app/typing';
import { cad } from '../../../lib/cad.ts';
import { shortWhen } from '../../../lib/dates.ts';

export type FieldType = 'uuid' | 'text' | 'long' | 'cents' | 'num' | 'bool' | 'date' | readonly string[];
const DISPUTE_KIND = ['payout', 'chargeback', 'small_claims'] as const;
const DISPUTE_REASON = ['not_received', 'deduction', 'wrong_amount', 'fraud', 'not_recognized', 'not_as_described', 'credit_not_processed', 'duplicate', 'other'] as const;
const ACCOUNTS = ['account_1', 'account_2', 'account_3', 'account_4', 'debit_1', 'debit_2', 'debit_3', 'debit_4', 'credit_1', 'credit_2', 'credit_3', 'credit_4'];
export const ACTIONS: Record<string, Record<string, FieldType>> = {
  alerts_read: {},
  api_key_revoke: { id: 'uuid' },
  identity_review: { id: 'uuid', approve: 'bool', fix: 'text', reason: 'text' },
  expense_add: { spent_on: 'date', category: 'text', amount_cents: 'cents', tax_cents: 'cents', paid_from: ['1010', '1020'], vendor: 'text', note: 'text', paid_by: 'uuid', repeat: 'bool' },
  expense_paid_back: { id: 'uuid', on: 'date', from: ['1010', '1020'] },
  expense_paid_back_undo: { id: 'uuid' },
  expense_no_receipt: { id: 'uuid', why: 'text' },
  expense_draft_confirm: { id: 'uuid', spent_on: 'date', amount_cents: 'cents', tax_cents: 'cents' },
  expense_draft_skip: { id: 'uuid' },
  expense_repeat_stop: { id: 'uuid' },
  expense_remove: { id: 'uuid' },
  payout_prepare: { id: 'uuid' },
  payout_approve: { id: 'uuid' },
  payout_day_reconcile: { day: 'date', bank_cents: 'cents' },
  dispute_open: { kind: DISPUTE_KIND, reason: DISPUTE_REASON, ref: 'text', amount_cents: 'cents', respond_by: 'date', provider_ref: 'text', claim: 'long' },
  dispute_update: { id: 'uuid', status: ['open', 'submitted', 'won', 'lost', 'settled', 'closed'], note: 'long' },
  review_decide: { id: 'uuid', publish: 'bool', reason: 'text' },
  bonus_code_make: { cents: 'cents', min_sale_cents: 'cents', email: 'text', days: 'text', max_uses: 'text', label: 'text' },
  resale_save: { id: 'uuid', device_id: 'uuid', title: 'text', storage: 'text', condition: 'text', colour: 'text', price_cents: 'cents', description: 'long' },
  resale_status: { id: 'uuid', to: ['draft', 'listed', 'reserved', 'sold'] },
  // invoices (0176): a sent invoice that changes becomes a new version, line by line here, at once on the website
  invoice_save: { id: 'uuid', party: 'uuid', to_name: 'text', to_company: 'text', to_email: 'text', to_address: 'text', due_on: 'date', notes: 'long' },
  invoice_line_set: { id: 'uuid', description: 'text', quantity: 'num', unit_cents: 'cents', hst: 'bool', item_id: 'uuid', drop: 'text' },
  invoice_change_drop: { id: 'uuid' },
  invoice_send: { id: 'uuid', by: ['email', 'hand'] },
  invoice_resend: { id: 'uuid', to: 'text' },
  invoice_pay: { id: 'uuid', method: ['etransfer', 'bank', 'cash'], amount_cents: 'cents', received_on: 'date', reference: 'text' },
  invoice_pay_undo: { id: 'uuid', payment: 'uuid', why: 'text' },
  invoice_void: { id: 'uuid', why: 'text' },
  // partner statements and the payout run (0183): the approvals of a statement are ADMIN_ACTIONS, what pays is MONEY_ACTIONS
  partner_statement_draft: {},
  partner_statement_check: { id: 'uuid', net_cents: 'num' },
  partner_statement_reopen: { id: 'uuid' },
  partner_correction_add: { partner_id: 'uuid', way: ['off', 'add'], cents: 'cents', reason: 'text' },
  partner_correction_drop: { id: 'uuid' },
  payout_run_start: {},
  payout_run_out: { id: 'uuid', reason: 'text' },
  payout_run_back: { id: 'uuid' },
  payout_run_prepare: { id: 'uuid' },
  payout_run_reopen: { id: 'uuid', reason: 'text' },
  payout_run_close: { id: 'uuid', reason: 'text' },
  ledger_entry: { posted_on: 'date', memo: 'text', ref: 'text', action: ['reverse'], id: 'text', ...Object.fromEntries(ACCOUNTS.map((k) => [k, 'text' as const])) },
  ledger_period: { month: 'date', action: ['reopen'] },
  data_check_answer: { key: 'text', subject_id: 'uuid', answer: ['later', 'correct'], reason: 'text' },
  data_check_remind: { id: 'uuid', subject: ['seller', 'sale'] },
  // outreach (0177). A pasted list is read in staff-ops.ts
  outreach_save: { id: 'uuid', kind: ['bulk', 'partner'], company: 'text', place: 'text', website: 'text', email: 'text', found_url: 'text', found_on: 'date', fits: 'text', no_refusal: 'bool', consent_note: 'text', consent_on: 'date' },
  outreach_import_look: { csv: 'long', checked: 'bool' },
  outreach_import_add: { drop: 'bool' },
  outreach_ask: { id: 'uuid', kind: ['bulk', 'partner'] },
  outreach_stop: { id: 'uuid', why: 'text' },
  outreach_again: { id: 'uuid' },
  // the Agents page (REQ-050): these two run app.agent_desk_do, not a door call
  agent_ask: { role: 'text', title: 'text', detail: 'long' },
  agent_cancel: { id: 'uuid' },
  // documents to sign (REQ-112): the server part of the kit runs these two, not a door call
  sign_remind: { id: 'uuid', signer: 'uuid' },
  sign_withdraw: { id: 'uuid', note: 'text' }
};
/** Money out. Never in ACTIONS: these run only on POST /staff/ops/money/do, which needs the five minute elevation token. */
export const MONEY_ACTIONS: Record<string, Record<string, FieldType>> = {
  payout_send: { id: 'uuid', reference: 'text' },
  payout_fail: { id: 'uuid', reason: 'text' },
  payout_awx_queue: { id: 'uuid' },
  payout_run_approve: { id: 'uuid', cents: 'num' },
  payout_run_pay: { id: 'uuid', reference: 'text' }
};
export const UUID36 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Dollars typed by a person ("$1,234.50") as whole cents, the same rule as the website's forms; null when it is not a number. */
export function dollarsToCents(v: string): number | null { const n = Number(amountText(v)); return Number.isFinite(n) ? Math.round(n * 100) : null; }

/** The values the app sent for one action as the parameters of the database action; only the listed fields pass. */
export function shapeAction(name: string, values: unknown, table: Record<string, Record<string, FieldType>> = ACTIONS): { ok: true; params: Record<string, unknown> } | { ok: false; message: string } {
  const spec = Object.prototype.hasOwnProperty.call(table, name) ? table[name]! : null;
  if (!spec) return { ok: false, message: 'That action is not available.' };
  const v = values && typeof values === 'object' ? (values as Record<string, unknown>) : {};
  const params: Record<string, unknown> = {};
  for (const [k, type] of Object.entries(spec)) {
    const raw = v[k];
    if (raw === undefined || raw === null) continue;
    if (type === 'bool') { params[k] = raw === true || raw === 'true' || raw === 'on'; continue; }
    const t = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : '';
    if (t === '') continue;
    const label = k === 'on' ? 'day' : k.replace(/_cents$/, '').replace(/_/g, ' ');
    if (type === 'uuid') { if (!UUID36.test(t)) return { ok: false, message: 'That item was not found.' }; params[k] = t; }
    else if (type === 'cents') { const c = dollarsToCents(t); if (c === null) return { ok: false, message: 'Enter the price in dollars.' }; params[k] = c; }
    else if (type === 'num') { const n = Number(amountText(t)); if (!Number.isFinite(n)) return { ok: false, message: `Write the ${label} as a number, like 2.` }; params[k] = n; }
    else if (type === 'date') { if (!DAY.test(t)) return { ok: false, message: `Write the ${label} as a date, like 2026-12-31.` }; params[k] = t; }
    else if (type === 'long') params[k] = t.slice(0, 2000);
    else if (type === 'text') params[k] = t.slice(0, 300);
    else { if (!(type as readonly string[]).includes(t)) return { ok: false, message: 'Choose one of the options.' }; params[k] = t; }
  }
  return { ok: true, params };
}

// Words the website's portal uses (src/features/portal/ui.tsx), the same here.
export { cad };
export const when = (iso: string | null | undefined): string => shortWhen(iso);
export const monthLabel = (month: string): string => new Date(`${month}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const monthOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
export const isMonth = (s: string | null | undefined): s is string => /^\d{4}-\d{2}-01$/.test(s ?? '');
/** A CSV cell the way the website's exports write it: quoted when needed, and one a spreadsheet would run as a formula is defused. */
export const csvCell = (v: unknown): string => { const t = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(t) && typeof v !== 'number' ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
