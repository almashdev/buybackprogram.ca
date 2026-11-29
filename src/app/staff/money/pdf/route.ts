import { textPdf } from '@/lib/pdf';
import { ask, getStaff } from '@/server/staff';
import type { Line } from '../page';

export const dynamic = 'force-dynamic';
const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// The month's company statement as a PDF, by ledger account, with its state (so far, draft or final).
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-\d{2}-01$/.test(month)) return new Response('Choose a month', { status: 400 });
  const d = await ask<{ status: string; statement: { lines: Line[]; in_cents: number; out_cents: number } }>('staff_read', 'money_view', { month });
  const label = new Date(`${month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  const body = [`Statement for ${label} (${d.status === 'live' ? 'so far' : d.status})`, '', ...d.statement.lines.map((l) => `${l.gl}  ${l.label}: ${l.side === 'in' ? 'in' : 'out'} ${money(l.cents)} (${l.count} items)`), '',
    `Money in: ${money(d.statement.in_cents)}`, `Money out: ${money(d.statement.out_cents)}`, '', 'Device purchases are stock until resold, so this is cash for the month, not profit.'].join('\n');
  const pdf = textPdf(`BuyBack Program statement ${month.slice(0, 7)}`, body, ['BuyBack Program', `Printed ${new Date().toISOString().slice(0, 10)}`]);
  return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="buyback-statement-${month.slice(0, 7)}.pdf"`, 'cache-control': 'private, no-store' } });
}
