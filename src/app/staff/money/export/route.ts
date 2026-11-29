import { ask, getStaff } from '@/server/staff';
import type { Line } from '../page';

export const dynamic = 'force-dynamic';
// The month's statement or its expenses as CSV, for the bookkeeper. Finance and Admin; the database enforces it too.
const cell = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(t) && typeof v !== 'number' ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const u = new URL(req.url).searchParams, month = /^\d{4}-\d{2}-01$/.test(u.get('month') ?? '') ? u.get('month')! : null;
  if (!month) return new Response('Choose a month', { status: 400 });
  const d = await ask<{ statement: { lines: Line[] }; expenses: Array<Record<string, string | number | null>> }>('staff_read', 'money_view', { month });
  const rows = u.get('what') === 'expenses'
    ? [['date', 'account', 'category', 'paid_to', 'note', 'amount'].join(','), ...d.expenses.map((e) => [cell(e.spent_on), cell(e.gl), cell(e.category), cell(e.vendor), cell(e.note), (Number(e.amount_cents) / 100).toFixed(2)].join(','))]
    : [['account', 'line', 'items', 'in', 'out'].join(','), ...d.statement.lines.map((l) => [l.gl, cell(l.label), l.count, l.side === 'in' ? (l.cents / 100).toFixed(2) : '', l.side === 'out' ? (l.cents / 100).toFixed(2) : ''].join(','))];
  return new Response(rows.join('\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="buyback-${u.get('what') === 'expenses' ? 'expenses' : 'statement'}-${month.slice(0, 7)}.csv"`, 'cache-control': 'private, no-store' } });
}
