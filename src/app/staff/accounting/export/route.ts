import { isDay, isView, ledgerCsv, ledgerTables } from '@/features/ledger/ledger';
import { accountingPdf, pdfResponse } from '@/server/staff-pdf';
import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// Any Accounting view as CSV or PDF, for the accountant. Finance and Admin; the database enforces it too.
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const u = new URL(req.url).searchParams;
  const view = isView(u.get('view') ?? '') ? u.get('view')! : 'tb';
  const q = { view, ...(isDay(u.get('from') ?? '') ? { from: u.get('from') } : {}), ...(isDay(u.get('to') ?? '') ? { to: u.get('to') } : {}), ...(/^\d{4}$/.test(u.get('account') ?? '') ? { account: u.get('account') } : {}) };
  const d = await ask<Record<string, unknown>>('staff_read', 'accounting', q);
  if (u.get('format') === 'pdf') return pdfResponse(accountingPdf(view, d));
  const name = `buyback-${view}-${String(d.from)}-${String(d.to)}`;
  return new Response(ledgerCsv(ledgerTables(d, true)), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"`, 'cache-control': 'private, no-store' } });
}
