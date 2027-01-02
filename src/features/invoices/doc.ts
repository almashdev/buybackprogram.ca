// An invoice as the website, the phone app and the PDF show it (0176). The database counts the money and refuses what is not
// allowed; the same arithmetic is here so the form can show a total while a person types. Pure: unit tested.
import { amountText } from '@almash/kit/native-app/typing';

export type State = 'draft' | 'sent' | 'partly_paid' | 'paid' | 'void';
export type Method = 'etransfer' | 'bank' | 'cash';
export interface Doc {
  number: string; version: number; state: State; replaced: boolean; sent: boolean; late: boolean; issued_on: string | null; due_on: string | null;
  from: { name: string; address: string; hst_number: string | null }; to: { name: string | null; company: string | null; email: string | null; address: string | null };
  notes: string | null; hst_bps: number; lines: Array<{ description: string; quantity: number; unit_cents: number; hst: boolean; amount_cents: number }>;
  subtotal_cents: number; hst_cents: number; total_cents: number; paid_cents: number; owed_cents: number;
  payments: Array<{ on: string; method: Method; amount_cents: number }>; pay: { etransfer: string | null; bank: string | null };
}
export interface Row { id: string; number: string; state: State; late: boolean; changing: boolean; who: string; person: string | null; issued_on: string | null; due_on: string | null; total_cents: number; paid_cents: number; owed_cents: number; created_at: string }
export interface List { may_write: boolean; totals: { owed_cents: number; open: number; late_cents: number; late: number; drafts: number; paid_30d_cents: number }; rows: Row[] }
export interface Invoice {
  id: string; may_write: boolean; status: 'draft' | 'sent' | 'void'; doc: Doc; /** the shop device of each line of doc */ items: Array<string | null>; link: string | null; draft: (Doc & { items: Array<string | null> }) | null;
  versions: Array<{ version: number; issued_on: string; total_cents: number; by: string | null }>;
  payments: Array<{ id: string; received_on: string; method: Method; amount_cents: number; reference: string | null; by: string | null; undone_at: string | null; undone_by: string | null; undone_why: string | null }>;
  history: Array<{ at: string; what: string; who: string }>; lead: { id: string; name: string } | null; partner: string | null; shop: string[];
  sent_to: string | null; mailed_at: string | null; reminders: number; reminded_on: string | null; void_reason: string | null; voided_at: string | null; cash: boolean; today: string;
}
export interface Person { kind: 'lead' | 'partner'; id: string; name: string | null; company: string | null; email: string | null }
export interface Sold { id: string; number: string; title: string; price_cents: number }
export interface Form { hst_bps: number; hst_on: boolean; hst_ready: boolean; due_days: number; pay_ready: boolean; cash: boolean; pick: Person | null; people: Person[]; items: Sold[] }

export const STATES: Record<State, string> = { draft: 'draft', sent: 'sent', partly_paid: 'partly paid', paid: 'paid', void: 'void' };
export const TONE: Record<State, 'muted' | 'warm' | 'ok'> = { draft: 'muted', sent: 'warm', partly_paid: 'warm', paid: 'ok', void: 'muted' };
export const METHODS: Record<Method, string> = { etransfer: 'Interac e-Transfer', bank: 'Bank transfer', cash: 'Cash' };
export const LIST_VIEWS: Array<[string, string]> = [['all', 'All'], ['open', 'To collect'], ['late', 'Late'], ['draft', 'Drafts'], ['paid', 'Paid'], ['void', 'Void']];
export const isView = (v: string | null | undefined): v is string => LIST_VIEWS.some(([k]) => k === v);
export const TOKEN = /^[0-9a-f]{64}$/;
export const personLabel = (p: Person): string => [p.company, p.name, p.email].filter(Boolean).join(', ');
export const taxLabel = (bps: number): string => `HST ${Number((bps / 100).toFixed(2))}%`;

const half = (n: number, by: number): number => (n < 0 ? -1 : 1) * Math.floor((Math.abs(n) + by / 2) / by) || 0;
/** Quantity (two decimals at most) times price, a half cent away from zero, as the database rounds. */
export const lineCents = (quantity: number, unit: number): number => half(Math.round(quantity * 100) * unit, 100);
/** A shop price has the HST in it: the price before tax that goes on the line. */
export const beforeTax = (cents: number, bps: number): number => half(cents * 10000, 10000 + bps);

export interface Line { key: number; description: string; quantity: string; price: string; hst: boolean; item_id: string | null }
export interface Draft { name: string; company: string; email: string; address: string; due_on: string; notes: string; lines: Line[] }
/** A number as typed: null when the box is empty, NaN when it is not a number. */
export const typed = (t: string): number | null => { const v = amountText(t); return v === '' ? null : /^-?(\d+\.?\d*|\.\d+)$/.test(v) ? Number(v) : NaN; };
export const cents = (t: string): number | null => { const n = typed(t); return n === null ? null : Math.round(n * 100); };
const blank = (l: Line) => !l.description.trim() && !l.price.trim() && !l.item_id;
/** The lines with something in them, as the database takes them. */
export const filled = (d: Draft) => d.lines.filter((l) => !blank(l)).map((l) => ({ description: l.description.trim(), quantity: typed(l.quantity) ?? 1, unit_cents: cents(l.price) ?? 0, hst: l.hst, item_id: l.item_id }));
export function totals(d: Draft, bps: number): { subtotal: number; hst: number; total: number } {
  const rows = filled(d).filter((l) => Number.isFinite(l.quantity) && Number.isFinite(l.unit_cents)).map((l) => ({ hst: l.hst, c: lineCents(l.quantity, l.unit_cents) }));
  const subtotal = rows.reduce((a, r) => a + r.c, 0), hst = half(rows.filter((r) => r.hst).reduce((a, r) => a + r.c, 0) * bps, 10000);
  return { subtotal, hst, total: subtotal + hst };
}
/** What still has to be filled in before the form can be saved, in words, in the order of the form. */
export function missing(d: Draft): string[] {
  const out: string[] = [];
  if (!d.name.trim() && !d.company.trim()) out.push('a name or a company');
  if (d.email.trim() && !/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(d.email.trim())) out.push('a full email address');
  const lines = d.lines.filter((l) => !blank(l));
  if (!lines.length) out.push('one line with a price');
  lines.forEach((l, i) => {
    const at = lines.length > 1 ? ` on line ${i + 1}` : '', q = typed(l.quantity), u = cents(l.price);
    if (!l.description.trim()) out.push(`what it is for${at}`);
    if (q !== null && !(q > 0)) out.push(`a quantity above zero${at}`);
    if (u === null || !Number.isFinite(u) || u === 0) out.push(`the price${at}`);
  });
  return out;
}
