// A partner's monthly statement as the website, the phone app and the PDF show it (0184). The database counts the money; here are
// the words and the order. Pure: unit tested.
import { cadExact } from '../../lib/cad.ts';
import { longDate, monthYear } from '../../lib/dates.ts';

export type Kind = 'carried' | 'earning' | 'correction' | 'waiting';
export type Status = 'draft' | 'checked' | 'approved' | 'void';
export interface Line { kind: Kind; label: string; on: string; cents: number; why: string | null }
/** What a partner reads: no id, no seller, no sale code. */
export interface Statement {
  partner?: string; month: string; lines: Line[]; earned_cents: number; correction_cents: number; carried_cents: number; waiting_cents: number; net_cents: number; pay_cents: number; carried_out_cents: number; min_cents: number;
  approved_at: string | null; paid_at: string | null; paid_ref: string | null;
}
export interface StaffLine extends Line { correction: string | null; earning: string | null }
export interface StaffStatement extends Omit<Statement, 'lines'> {
  id: string; me: string; status: Status; partner: string; partner_id: string; email: string | null; link: string; lines: StaffLine[];
  checked_by: string | null; checked_id: string | null; checked_at: string | null; approved_by: string | null; paid_by: string | null; void_reason: string | null; voided_at: string | null; my_correction: boolean;
  sales: Record<string, { id: string; code: string }>; others: Array<{ id: string; month: string; status: Status; pay_cents: number; paid_at: string | null }>;
}
export interface Row extends Omit<Statement, 'lines'> { id: string; partner: string; status: Status; made_at: string }
export interface List { me: string; min_cents: number; day: number; totals: { draft: number; checked: number; to_pay_cents: number }; partners: Array<{ id: string; name: string }>; rows: Row[] }

export const LIST_VIEWS: Array<[string, string]> = [['open', 'To check and approve'], ['pay', 'To pay'], ['paid', 'Paid'], ['all', 'All']];
export const isView = (v: string | null | undefined): v is string => LIST_VIEWS.some(([k]) => k === v);
export const isMonthKey = (v: string): boolean => /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
export const KINDS: Record<Kind, string> = { carried: 'Carried from before', earning: 'Earned', correction: 'Correction', waiting: 'Not counted yet' };

/** Where a statement stands, in one or two words. */
export const stateOf = (s: { status: Status; paid_at: string | null; pay_cents: number }): { text: string; tone: 'muted' | 'warm' | 'ok' } =>
  s.status === 'void' ? { text: 'void', tone: 'muted' } : s.status === 'draft' ? { text: 'to check', tone: 'warm' } : s.status === 'checked' ? { text: 'to approve', tone: 'warm' }
    : s.paid_at ? { text: 'paid', tone: 'ok' } : s.pay_cents > 0 ? { text: 'to pay', tone: 'warm' } : { text: 'carried over', tone: 'muted' };

/** What happens with the money, in one sentence. The same for the partner, the staff page and the PDF. */
export function outcome(s: Pick<Statement, 'pay_cents' | 'carried_out_cents' | 'min_cents' | 'paid_at' | 'paid_ref'>): string {
  if (s.paid_at) return `Paid ${cadExact(s.pay_cents)} on ${longDate(s.paid_at)}${s.paid_ref ? `, reference ${s.paid_ref}` : ''}.`;
  if (s.pay_cents > 0) return `To pay: ${cadExact(s.pay_cents)}.`;
  if (s.carried_out_cents > 0) return `${cadExact(s.carried_out_cents)} moves to the next statement: we pay from ${cadExact(s.min_cents)}.`;
  if (s.carried_out_cents < 0) return `${cadExact(-s.carried_out_cents)} comes off the next statement.`;
  return 'Nothing to pay.';
}
/** The sums under the lines; a sum that is zero is left out. */
export function sums(s: Statement): Array<[string, string]> {
  const rows: Array<[string, number]> = [['Earned', s.earned_cents], ['Corrections', s.correction_cents], ['Carried from before', s.carried_cents]];
  return [...rows.filter(([, c]) => c !== 0).map(([k, c]): [string, string] => [k, cadExact(c)]), ['Total', cadExact(s.net_cents)], ...(s.waiting_cents ? [['Not counted yet', cadExact(s.waiting_cents)] as [string, string]] : [])];
}
export const monthLabel = (month: string): string => monthYear(month);
export const WAYS: Array<[string, string]> = [['off', 'Take it off'], ['add', 'Add it']];
export const fileName = (month: string): string => `partner-statement-${month.slice(0, 7)}.pdf`;
