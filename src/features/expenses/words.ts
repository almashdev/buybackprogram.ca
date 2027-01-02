import { cadExact } from '../../lib/cad.ts';
import { csvCell } from '../mobile/modules/staff-ops-shape.ts';
// What an expense says about its receipt and who paid it: the same words on the website (Money) and in the app. Pure.
export interface Expense { id: string; spent_on: string; category: string; gl: string; amount_cents: number; vendor: string; note: string | null;
  tax_cents: number; receipt: { id: string; pdf: boolean } | null; no_receipt_why: string | null; paid_by: string | null; mine: boolean; paid_back_on: string | null; paid_back_by: string | null }
export interface Draft { id: string; due_on: string; vendor: string; category: string; amount_cents: number; tax_cents: number; paid_by: string | null }
export interface Missing { id: string; spent_on: string; vendor: string; category: string; amount_cents: number }
export interface Repeat { id: string; vendor: string; category: string; amount_cents: number; next_on: string; paid_by: string | null }
export interface ExpenseView { expenses: Expense[]; waiting: { drafts: Draft[]; missing: Missing[] }; repeats: Repeat[]; people: Array<{ id: string; name: string }>; categories: Array<{ slug: string; label: string }> }

export const COMPANY = 'The company';
export const ADDED = 'Added. Its receipt goes in the list below.';
export const CHECK_INTRO = 'A receipt is a photo or a PDF. A repeating cost is in the books only after you confirm it.';
/** Who paid, and if that person has their money back. */
export const paidWords = (e: Pick<Expense, 'paid_by' | 'paid_back_on' | 'paid_back_by'>): string =>
  !e.paid_by ? COMPANY : e.paid_back_on ? `${e.paid_by}, paid back ${e.paid_back_on}${e.paid_back_by ? ` (recorded by ${e.paid_back_by})` : ''}` : `${e.paid_by}, not paid back yet`;
export const receiptWords = (e: Pick<Expense, 'receipt' | 'no_receipt_why'>): string => (e.receipt ? 'yes' : e.no_receipt_why ? `none: ${e.no_receipt_why}` : 'missing');
/** Cents as a form shows them: 1234.50 */
export const dollars = (cents: number): string => (cents / 100).toFixed(2);
export const draftLine = (d: Draft): string => `${cadExact(d.amount_cents)}, due ${d.due_on}`;
export const expensesCsv = (rows: Expense[]): string =>
  [['date', 'account', 'category', 'paid_to', 'note', 'amount', 'gst_hst', 'paid_by', 'paid_back_on', 'receipt'].join(','),
    ...rows.map((e) => [csvCell(e.spent_on), csvCell(e.gl), csvCell(e.category), csvCell(e.vendor), csvCell(e.note), dollars(Number(e.amount_cents)), dollars(Number(e.tax_cents)), csvCell(e.paid_by ?? COMPANY), csvCell(e.paid_back_on), csvCell(receiptWords(e))].join(','))].join('\n');
