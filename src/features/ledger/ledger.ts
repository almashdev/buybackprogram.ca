// The books' reports: one database read per view, turned into titled tables. The Accounting page, the CSV and the
// PDF use these same rows, so what the accountant gets is what Finance saw. (Ported from the Ajar ledger views.)
export const VIEWS = { tb: 'Trial balance', pl: 'Profit and loss', bs: 'Balance sheet', gl: 'General ledger', tax: 'GST/HST return', payouts: 'Payouts owed', journal: 'Manual entries' } as const;
export type LedgerView = keyof typeof VIEWS;
export const isView = (v: string): v is LedgerView => Object.hasOwn(VIEWS, v);
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
export interface LedgerTable { title: string; head: string[]; rows: string[][] }
type R = Record<string, unknown>;
const list = (v: unknown): R[] => (Array.isArray(v) ? (v as R[]) : []);
const n = (v: unknown) => Number(v ?? 0);
const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const money = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The tables for one view. `plain` writes amounts as 1234.56 (for the CSV), else as money. */
export function ledgerTables(d: R, plain = false): LedgerTable[] {
  const $ = (v: unknown) => (plain ? (n(v) / 100).toFixed(2) : money(n(v)));
  const blank = (v: unknown) => (n(v) ? $(v) : '');
  const tb = (title: string, head: string[], rows: string[][]): LedgerTable => ({ title, head, rows });
  switch (d.view) {
    case 'tb': {
      const rows = list(d.rows);
      const dr = (r: R) => Math.max(n(r.debit_cents) - n(r.credit_cents), 0); const cr = (r: R) => Math.max(n(r.credit_cents) - n(r.debit_cents), 0);
      return [tb('Trial balance', ['Account', 'Name', 'Debit', 'Credit'], [...rows.map((r) => [t(r.code), t(r.name), blank(dr(r)), blank(cr(r))]),
        ['', 'Total', $(rows.reduce((a, r) => a + dr(r), 0)), $(rows.reduce((a, r) => a + cr(r), 0))]])];
    }
    case 'pl': {
      const rows = list(d.rows);
      return [tb('Income', ['Account', 'Name', 'Amount'], [...rows.filter((r) => r.type === 'revenue').map((r) => [t(r.code), t(r.name), $(r.cents)]), ['', 'Total income', $(d.revenue_cents)]]),
        tb('Expenses', ['Account', 'Name', 'Amount'], [...rows.filter((r) => r.type === 'expense').map((r) => [t(r.code), t(r.name), $(r.cents)]), ['', 'Total expenses', $(d.expense_cents)]]),
        tb('Result', ['', 'Measure', 'Amount'], [['', 'Net income', $(d.net_cents)]])];
    }
    case 'bs': {
      const rows = list(d.rows);
      const part = (type: string) => rows.filter((r) => r.type === type && n(r.cents) !== 0).map((r) => [t(r.code), t(r.name), $(r.cents)]);
      return [tb('Assets', ['Account', 'Name', 'Amount'], [...part('asset'), ['', 'Total assets', $(d.assets_cents)]]),
        tb('Liabilities', ['Account', 'Name', 'Amount'], [...part('liability'), ['', 'Total liabilities', $(d.liabilities_cents)]]),
        tb('Equity', ['Account', 'Name', 'Amount'], [...part('equity'), ['', 'Earnings to date', $(d.earnings_cents)], ['', 'Total equity', $(d.equity_cents)]])];
    }
    case 'gl': return [tb('General ledger', ['Date', 'Entry', 'Reference', 'What', 'Account', 'Debit', 'Credit', 'Seller, staff or partner'],
      list(d.rows).map((r) => [t(r.posted_on), t(r.id), t(r.ref), t(r.memo), `${t(r.code)} ${t(r.name)}`, blank(r.debit_cents), blank(r.credit_cents), t(r.party)]))];
    case 'tax': return [tb('GST/HST return (GST34)', ['Line', 'What', 'Amount'], list(d.lines).map((r) => [t(r.line), t(r.label), $(r.cents)]))];
    case 'payouts': return [tb('Payouts owed', ['Owed on', 'To', 'Owed'], [...list(d.rows).map((r) => [t(r.what), t(r.name), $(r.cents)]), ['Total', '', $(d.total_cents)]])];
    case 'journal': return [tb('Manual entries and expenses', ['Entry', 'Date', 'What', 'Lines', 'By', 'State'], list(d.rows).map((r) => [t(r.id), t(r.posted_on), `${t(r.memo)}${r.ref ? ` (${t(r.ref)})` : ''}`,
      list(r.lines).map((l) => `${t(l.code)} ${n(l.debit_cents) ? `Dr ${$(l.debit_cents)}` : `Cr ${$(l.credit_cents)}`}`).join('; '), t(r.by), r.kind === 'reversal' ? 'Reversal' : r.reversed ? 'Reversed' : 'Posted'])),
      tb('Audit log', ['When', 'Who', 'Action', 'Entry or month', 'What'], list(d.audit).map((a) => [t(a.at).slice(0, 16).replace('T', ' '), t(a.who), t(a.action).replace('ledger.', ''), t(a.subject), t(a.memo)]))];
    default: return [];
  }
}
const cell = (v: string) => { const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
/** A CSV with every table, one after another. */
export const ledgerCsv = (tables: LedgerTable[]): string => tables.map((x) => [[x.title], x.head, ...x.rows].map((r) => r.map(cell).join(',')).join('\n')).join('\n\n');
/** Plain text for the PDF. */
export const ledgerText = (tables: LedgerTable[]): string => tables.map((x) => [x.title, x.head.join(' | '), ...x.rows.map((r) => r.join(' | '))].join('\n')).join('\n\n');
