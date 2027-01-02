// The Admin and second-person actions on the staff pages (REQ-094): finalise a month, lock commissions and set a tier, the
// Airwallex switch, verify a bank account, take a payout off Airwallex, approve a payout above the Finance limit and add a review
// from elsewhere. None of them sends money or mail to many people (those are the Face ID actions). Each is the same call the
// website's form makes; the database checks the role and the second person, so a page shows these only to an Admin as on the site.
import type { FieldType } from './staff-ops-shape.ts';
import type { Act, Block, Field } from './staff-ops-model.ts';

/** Run as admin_do, on POST /staff/ops/admin/do. */
export const ADMIN_ACTIONS: Record<string, Record<string, FieldType>> = {
  statement_finalise: { month: 'date' },
  commission_lock: { month: 'date' },
  commission_tier_set: { min_devices: 'text', per_device_cents: 'cents' },
  payout_switch: { on: ['true', 'false'] },
  payout_bank_verify: { id: 'uuid' },
  payout_awx_release: { id: 'uuid', checked: 'bool' },
  partner_statement_approve: { id: 'uuid' },
  partner_statement_void: { id: 'uuid', reason: 'text' },
  outside_review_add: { rating: ['5', '4', '3', '2', '1'], name: 'text', body: 'long', written_on: 'date', review_url: 'text' },
  outreach_decide: { id: 'uuid', approve: 'bool', why: 'text' },
  outreach_leave_out: { id: 'uuid' },
  outreach_words_save: { kind: ['bulk', 'partner'], step: ['1', '2', '3'], subject: 'text', body: 'long' }
};
/** Run as staff_do (the database wants an Admin who did not prepare the payout), on the ordinary route. */
export const APPROVE_ACTION = 'payout_approve';

const f = (key: string, label: string, kind: Field['kind'] = 'text', more: Partial<Field> = {}): Field => ({ key, label, kind, ...more });
const admin = (a: Omit<Act, 'admin'>): Act => ({ ...a, admin: true });
export interface Me { id: string; role: string }

/** Money page: finalise a past month that is not final yet. */
export function moneyAdmin(status: string, month: string, thisMonth: string, me: Me | null): Block[] {
  if (me?.role !== 'admin' || status === 'final' || month >= thisMonth) return [];
  return [{ t: 'form', title: 'Close the month for good', intro: 'A final month takes no more expenses.', act: admin({ name: 'statement_finalise', label: 'Finalise this month', confirm: 'Finalise? The month then takes no more expenses.', done: 'Final.', values: { month } }) }];
}
/** Commissions page: lock the month (statements go out by email) and set a tier. */
export function commissionAdmin(locked: boolean, month: string, me: Me): Block[] {
  if (me.role !== 'admin') return [];
  return [
    ...(locked ? [] : [{ t: 'form' as const, title: 'Lock the month', intro: 'Each person gets their statement by email.', act: admin({ name: 'commission_lock', label: 'Lock the month and send statements', confirm: 'Lock this month? Each person gets their statement by email.', done: 'Locked. Statements sent.', values: { month } }) }]),
    { t: 'form', title: 'Set a tier', intro: 'The same tier applies to every paid device in the month once a person reaches it.', act: admin({ name: 'commission_tier_set', label: 'Save the tier', done: 'Saved.', fields: [f('min_devices', 'From devices in the month', 'int', { required: true }), f('per_device_cents', 'Per device, in dollars', 'money', { required: true })] }) }
  ];
}
/** A payout row: approve above the Finance limit (an Admin who did not prepare it), or take it off Airwallex. */
export function payoutAdminActs(y: { id: string; status: string; needs_approval: boolean; prepared_by: string | null; awx: { queued: boolean; transfer_id: string | null; status?: string | null; request_id: string | null; claimed: boolean } | null }, me: Me | null): Act[] {
  if (me?.role !== 'admin') return [];
  if (y.status === 'ready' && y.needs_approval && y.prepared_by !== me.id) return [{ name: 'payout_approve', label: 'Approve', kind: 'primary', done: 'Approved.', values: { id: y.id } }];
  if (y.awx?.queued && (!y.awx.transfer_id || y.awx.status?.startsWith('APPROVAL_'))) return [admin({ name: 'payout_awx_release', label: 'Take it off Airwallex', kind: 'quiet', done: 'Taken off.', values: { id: y.id },
    fields: y.awx.claimed ? [f('checked', y.awx.transfer_id ? `Transfer ${y.awx.transfer_id} is cancelled in Airwallex` : `No transfer with request ${y.awx.request_id ?? ''} exists in Airwallex`, 'bool', { required: true })] : [] })];
  return [];
}
/** Banks view: switch Airwallex payouts on or off. */
export function banksSwitch(on: boolean, me: Me | null): Block[] {
  if (me?.role !== 'admin') return [];
  return [{ t: 'form', title: 'Airwallex payouts', act: admin({ name: 'payout_switch', label: on ? 'Turn Airwallex payouts off' : 'Turn Airwallex payouts on', done: 'Saved.', values: { on: on ? 'false' : 'true' } }) }];
}
/** A bank account row: verify it after calling the seller. */
export function bankVerifyAct(id: string, verified: boolean, me: Me | null): Act[] {
  return me?.role === 'admin' && !verified ? [admin({ name: 'payout_bank_verify', label: 'Verified with the seller', done: 'Verified.', confirm: 'Did you call the seller and read back the institution, transit and last four digits?', values: { id } })] : [];
}
/** Reviews page: a review left anywhere else, copied exactly with its link. */
export function reviewAdmin(me: Me | null): Block[] {
  if (me?.role !== 'admin') return [];
  return [{ t: 'form', title: 'Add a review from elsewhere', intro: 'Reviews on the business profile come in by themselves every morning. For a review left anywhere else, copy the stars, the name and the words exactly and add the link, so anyone can check it. It is published as written.',
    act: admin({ name: 'outside_review_add', label: 'Add the review', done: 'Added and published.', fields: [f('rating', 'Stars', 'pick', { options: ['5', '4', '3', '2', '1'].map((v) => ({ value: v, label: v })), value: '5' }), f('name', "Reviewer's name as shown", 'text', { required: true }),
      f('body', 'Their words, exactly', 'long', { required: true }), f('written_on', 'Date written (optional)', 'date'), f('review_url', 'Link to the review (https://)', 'text', { required: true })] }) }];
}
