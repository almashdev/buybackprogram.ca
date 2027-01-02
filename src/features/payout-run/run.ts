// The weekly payout run as the website and the phone app show it (0183). The database decides who may do what; here are the words,
// and which action a row or the run offers. Pure: unit tested.
import { cadExact } from '../../lib/cad.ts';
import { shortDay } from '../../lib/dates.ts';

export type Kind = 'seller' | 'partner' | 'staff';
export type RunState = 'open' | 'prepared' | 'approved' | 'done';
export interface Row { id: string; kind: Kind; cents: number; who: string; method: string | null; pay_to: string | null; reasons: string[]; state: 'in' | 'out' | 'dropped' | 'paid'; why: string | null; by: string | null; reference: string | null; paid_at: string | null; url: string; blockers: string[]; mine: boolean; awx: string | null }
export interface Run {
  id: string; week: string; status: RunState; made_at: string; made_by: string | null; prepared_id: string | null; prepared_by: string | null; prepared_at: string | null; approved_by: string | null; approved_at: string | null; done_at: string | null; closed_by: string | null; close_reason: string | null;
  in_count: number; in_cents: number; paid_count: number; paid_cents: number; /** due now and not in this open run */ more: number; kinds: Partial<Record<Kind, { count: number; cents: number }>>; rows: Row[];
}
export interface View { me: string; role: string; awx_on: boolean; day: number; on: boolean; promise_hours: number; due: { count: number; cents: number }; live: string | null; run: Run | null;
  past: Array<{ id: string; week: string; made_at: string; done_at: string | null; approved_by: string | null; paid_count: number; paid_cents: number; left_out: number }> }

export const KINDS: Record<Kind, string> = { seller: 'Sellers', partner: 'Partners', staff: 'Staff commission' };
export const KIND: Record<Kind, string> = { seller: 'Seller', partner: 'Partner', staff: 'Staff' };
export const STATES: Record<RunState, { text: string; tone: 'warm' | 'ok' }> = { open: { text: 'to check', tone: 'warm' }, prepared: { text: 'to approve', tone: 'warm' }, approved: { text: 'to pay', tone: 'warm' }, done: { text: 'done', tone: 'ok' } };
const WAYS: Record<string, string> = { etransfer: 'Interac e-Transfer', cash: 'Cash', cheque: 'Cheque', bank: 'Bank transfer', store_credit: 'Store credit' };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const payTo = (r: Pick<Row, 'method' | 'pay_to'>): string => [r.method ? WAYS[r.method] ?? r.method.replace(/_/g, ' ') : '', r.pay_to].filter(Boolean).join(': ');
export const title = (u: Pick<Run, 'week'>): string => `Week of ${shortDay(u.week)}`;

/** When the run comes by itself. */
export const rhythm = (v: Pick<View, 'on' | 'day'>): string => (v.on ? `Collected by itself every ${DAYS[v.day - 1] ?? 'Monday'}. Two people, one approval.` : 'Runs are not collected by themselves now. Start one here.');
/** What stays the rule for a seller who waits: the week is longer than the promise. */
export const promise = (v: Pick<View, 'promise_hours'>): string => `Sellers are promised their money in ${v.promise_hours} hours. Pay them on Payouts any day, or start a run sooner.`;
/** What the person at the page does now. */
export function now(v: View, u: Run): string {
  if (u.status === 'open') return 'Read each row. Leave out what should wait, then send the run on for approval. A row with something in its way waits by itself.';
  if (u.status === 'prepared') return u.prepared_id === v.me ? 'You prepared it. An Admin who is not you approves it.' : v.role === 'admin' ? 'Check the rows and the total. A payment that changes after your approval drops out by itself.' : 'It waits for an Admin who did not prepare it.';
  if (u.status === 'approved') return `${v.awx_on ? 'What Airwallex has is ticked off by itself. Pay' : 'Nothing is sent by itself. Pay'} each other row from the bank, then tick it off with its reference.`;
  return u.close_reason ? `${u.closed_by ?? 'Somebody'} ended it: ${u.close_reason}` : 'Every payment is made.';
}
export const mayApprove = (v: View, u: Run): boolean => u.status === 'prepared' && v.role === 'admin' && u.prepared_id !== v.me;
/** The actions of one row. */
export const mayLeaveOut = (u: Run, r: Row): boolean => r.state === 'in' && u.status !== 'done' && !r.awx?.startsWith('Airwallex has it');
export const mayPutBack = (u: Run, r: Row): boolean => r.state === 'out' && u.status === 'open';
export const mayTick = (u: Run, r: Row): boolean => r.state === 'in' && u.status === 'approved' && !r.awx?.startsWith('Airwallex has it') && r.blockers.length === 0;
/** The state of one row, in words. */
export function rowState(r: Row, approving = false): string {
  if (r.state === 'paid') return `Paid ${shortDay(r.paid_at)}${r.reference ? `, reference ${r.reference}` : ''}`;
  if (r.state === 'dropped') return `Dropped out, do not pay it. ${r.why ?? ''}`.trim();
  if (r.state === 'out') return `Left out${r.by ? ` by ${r.by}` : ''}. ${r.why ?? ''}`.trim();
  return [...(approving && r.mine ? ['You prepared or earn this one, so it drops out when you approve'] : []), ...r.blockers, ...(r.awx ? [r.awx] : [])].join('. ');
}
/** What a person reads beside a locked month of commission. */
export const commissionPaid = (x: { cents: number; paid_at: string | null } | undefined): string => (!x ? '' : x.paid_at ? shortDay(x.paid_at) : x.cents > 0 ? 'With the next payout run' : 'Comes off the next months');
export const sumOf = (u: Run): string => (Object.keys(KINDS) as Kind[]).filter((k) => u.kinds[k]).map((k) => `${KINDS[k]}: ${u.kinds[k]!.count}, ${cadExact(u.kinds[k]!.cents)}`).join('. ');
