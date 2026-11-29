// The books' reports: one database read per view, turned into titled tables by the @almash/ledger package. The Accounting
// page, the CSV and the PDF use these same rows, so what the accountant gets is what Finance saw. Two views are
// BuyBack's own (what is owed on three payable accounts, and expenses with the audit log beside manual entries).
import { VIEWS, isDay, isView, ledgerCsv as packageCsv, ledgerTables as packageTables, type LedgerTable, type LedgerView } from '../../../packages/ledger/src/index.ts';

export { VIEWS, isDay, isView };
export type { LedgerTable, LedgerView };
type R = Record<string, unknown>;
const list = (v: unknown): R[] => (Array.isArray(v) ? (v as R[]) : []);
const n = (v: unknown) => Number(v ?? 0);
const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const money = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The tables for one view. `plain` writes amounts as 1234.56 (for the CSV), else as money. */
export function ledgerTables(d: R, plain = false): LedgerTable[] {
  const $ = (v: unknown) => (plain ? (n(v) / 100).toFixed(2) : money(n(v)));
  if (d.view === 'payouts') return [{ title: 'Payouts owed', head: ['Owed on', 'To', 'Owed'], rows: [...list(d.rows).map((r) => [t(r.what), t(r.name), $(r.cents)]), ['Total', '', $(d.total_cents)]] }];
  if (d.view === 'journal') {
    return [{ title: 'Manual entries and expenses', head: ['Entry', 'Date', 'What', 'Lines', 'By', 'State'], rows: list(d.rows).map((r) => [t(r.id), t(r.posted_on), `${t(r.memo)}${r.ref ? ` (${t(r.ref)})` : ''}`,
        list(r.lines).map((l) => `${t(l.code)} ${n(l.debit_cents) ? `Dr ${$(l.debit_cents)}` : `Cr ${$(l.credit_cents)}`}`).join('; '), t(r.by), r.kind === 'reversal' ? 'Reversal' : r.reversed ? 'Reversed' : 'Posted']) },
      { title: 'Audit log', head: ['When', 'Who', 'Action', 'Entry or month', 'What'], rows: list(d.audit).map((a) => [t(a.at).slice(0, 16).replace('T', ' '), t(a.who), t(a.action).replace('ledger.', ''), t(a.subject), t(a.memo)]) }];
  }
  // BuyBack says income, not revenue
  return packageTables(d, plain, { party: 'Seller, staff or partner', money: (c) => money(c) }).map((x) => (x.title === 'Revenue' ? { ...x, title: 'Income', rows: x.rows.map((r) => r.map((c) => (c === 'Total revenue' ? 'Total income' : c))) } : x));
}
/** A CSV with every table, one after another (quoted, and a cell a spreadsheet would run as a formula is defused). */
export const ledgerCsv = (tables: LedgerTable[]): string => packageCsv(tables);
/** Plain text for the PDF. */
export const ledgerText = (tables: LedgerTable[]): string => tables.map((x) => [x.title, x.head.join(' | '), ...x.rows.map((r) => r.join(' | '))].join('\n')).join('\n\n');
