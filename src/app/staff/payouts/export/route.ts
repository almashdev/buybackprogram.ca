import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The payout ledger as CSV (opens in any spreadsheet). Finance and Admin; the database enforces the same rule.
export async function GET() {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const d = await ask<{ rows: Array<Record<string, string | number | null>> }>('staff_read', 'payouts_list', { view: 'all' });
  const cols = ['sale_code', 'kind', 'status', 'amount_cents', 'method', 'seller_name', 'due_at', 'sent_at', 'reference', 'prepared_name', 'approved_name', 'note'];
  // a cell that starts with = + - or @ is prefixed so a spreadsheet never runs it as a formula
  const cell = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(t) && typeof v !== 'number' ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const csv = [cols.join(','), ...d.rows.map((r) => cols.map((c) => c === 'amount_cents' ? (Number(r[c]) / 100).toFixed(2) : cell(r[c])).join(','))].join('\n');
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="buyback-payouts.csv"', 'cache-control': 'private, no-store' } });
}
