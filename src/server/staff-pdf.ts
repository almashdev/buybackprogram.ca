import { isoDay } from '@almash/kit/time';
import { textPdf } from '@/lib/pdf';
import { VIEWS, ledgerTables, ledgerText } from '@/features/ledger/ledger';

// The two company PDFs Finance and Admin download: one month's statement and any Accounting view. The website's routes
// (staff/money/pdf, staff/accounting/export) and the app's signed link (api/m/v1/files/pdf) both build them here.
export interface StatementLine { gl: string; label: string; side: 'in' | 'out'; cents: number; count: number }
export interface StatementData { status: string; statement: { lines: StatementLine[]; in_cents: number; out_cents: number } }
const money = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const foot = () => ['BuyBack Program', `Printed ${isoDay()}`];
export interface Made { bytes: Uint8Array; name: string }

export function statementPdf(d: StatementData, month: string): Made {
  const label = new Date(`${month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  const body = [`Statement for ${label} (${d.status === 'live' ? 'so far' : d.status})`, '', ...d.statement.lines.map((l) => `${l.gl}  ${l.label}: ${l.side === 'in' ? 'in' : 'out'} ${money(l.cents)} (${l.count} items)`), '',
    `Money in: ${money(d.statement.in_cents)}`, `Money out: ${money(d.statement.out_cents)}`, '', 'Device purchases are stock until resold, so this is cash for the month, not profit.'].join('\n');
  return { bytes: textPdf(`BuyBack Program statement ${month.slice(0, 7)}`, body, foot()), name: `buyback-statement-${month.slice(0, 7)}.pdf` };
}

export function accountingPdf(view: string, d: Record<string, unknown>): Made {
  const head = `${VIEWS[view as keyof typeof VIEWS]}, ${view === 'tb' || view === 'bs' ? `as of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, CAD`;
  return { bytes: textPdf(`BuyBack Program: ${VIEWS[view as keyof typeof VIEWS]}`, `${head}\n\n${ledgerText(ledgerTables(d))}`, foot()), name: `buyback-${view}-${String(d.from)}-${String(d.to)}.pdf` };
}

export const pdfResponse = (p: Made): Response =>
  new Response(new Uint8Array(p.bytes), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${p.name}"`, 'cache-control': 'private, no-store' } });
