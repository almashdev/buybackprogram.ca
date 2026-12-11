import { pdfResponse, statementPdf, type StatementData } from '@/server/staff-pdf';
import { ask, getStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The month's company statement as a PDF, by ledger account, with its state (so far, draft or final).
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-\d{2}-01$/.test(month)) return new Response('Choose a month', { status: 400 });
  return pdfResponse(statementPdf(await ask<StatementData>('staff_read', 'money_view', { month }), month));
}
