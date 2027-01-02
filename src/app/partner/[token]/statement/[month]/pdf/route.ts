import { isMonthKey, type Statement } from '@/features/partner-statements/doc';
import { rpc } from '@/server/db';
import { partnerStatementPdf } from '@/server/partner-statement';

export const dynamic = 'force-dynamic';
/** An approved statement as a PDF, by the partner's own private link. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; month: string }> }) {
  const { token, month } = await params;
  const s = /^[0-9a-f]{32,80}$/.test(token) && isMonthKey(month) ? await rpc<Statement | null>('partner_statement_page', { p_token: token, p_month: month }) : null;
  return s ? partnerStatementPdf(s, s.partner ?? '') : new Response('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
}
